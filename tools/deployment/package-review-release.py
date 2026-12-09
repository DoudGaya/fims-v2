"""Build a source-only release, excluding credentials, local configuration and generated output."""
from pathlib import Path
import hashlib
import json
import subprocess
import tempfile
import zipfile

ROOT = Path(r'C:\projects\ccsa-deploy')
AUDIT = ROOT / 'audit-tools' / 'fims-staging-20261205'
RELEASES = ROOT / 'releases'
BASES = {
    'fims-v2': '8fa9123af4beadadfc5948a112d06846dc2b8dc2',
    'ccsa-mobile': 'e0ffd0b246f6e1f27dd03e03fbe76a82ddbc0c1d',
}

def git(repo, *args):
    result = subprocess.run(['git', '-c', 'safe.directory=' + repo.as_posix(), '-C', str(repo), *args], cwd=repo, capture_output=True, check=True)
    return result.stdout

def source_file(name):
    path = Path(name)
    return (name.startswith(('app/', 'components/', 'lib/', 'src/', 'prisma/', 'tools/', 'tests/', 'docs/'))
            and path.suffix in {'.ts', '.tsx', '.js', '.cjs', '.mjs', '.py', '.prisma', '.sql', '.md'}) or name == 'package.json'

def main():
    build_log = (AUDIT / 'review-production-build.log').read_text(encoding='utf-8-sig')
    if 'FIMS_BUILD_SUCCEEDED' not in build_log:
        raise RuntimeError('The production build must pass before packaging.')
    if (ROOT / 'audit-tools' / 'mobile-review-tsc.log').read_text(encoding='utf-8-sig').strip():
        raise RuntimeError('Resolve mobile type errors before packaging.')
    domain = (AUDIT / 'review-domain-tests.log').read_text(encoding='utf-8-sig')
    if '"checks":10,"passed":true' not in domain:
        raise RuntimeError('All ten staging domain checks are required.')
    api = (AUDIT / 'review-api-tests.log').read_text(encoding='utf-8-sig')
    if api.count('PASS ') < 5 or 'AssertionError' in api:
        raise RuntimeError('The final API checks must pass.')
    bundle = (ROOT / 'audit-tools' / 'mobile-review-bundle.log').read_text(encoding='utf-8-sig')
    if 'Exported:' not in bundle:
        raise RuntimeError('The Android bundle must be verified.')
    RELEASES.mkdir(exist_ok=True)
    target = RELEASES / 'fims-enrollment-review-20261208.zip'
    if target.exists():
        raise RuntimeError('A release with this name already exists; preserve it and choose a new version.')
    entries = {}
    manifest = {'release': 'FIMS enrollment review and household farms · 8 December 2026',
                'deployed': False, 'source_bases': BASES, 'source_files': {},
                'validated': ['Production build including TypeScript and page collection', '10 isolated database/domain check groups',
                              '5 authenticated web/mobile API check groups', 'Reporting, exports, operations, assets, GIS and registry unit suites',
                              'Mobile TypeScript, transport, household validation and offline farm sync', 'Android export bundle',
                              'Browser verification of subclusters, corrections and household farm UI'],
                'pending_rollout': ['Production migrations and application release', 'CTO account activation and export allowlist',
                                   'Signed mobile app distribution and signed-in physical-device acceptance', 'Production smoke checks'],
                'excluded': ['Environment files', 'Pre-existing mobile .gitignore change', 'Credentials', 'Database copies',
                             'Private audit extracts and settings', 'Compiled Next/Android output', 'Untracked non-source files']}
    with tempfile.TemporaryDirectory(prefix='review-package-check-', dir=ROOT / 'audit-tools') as scratch:
        scratch_root = Path(scratch).resolve()
        if not scratch_root.is_relative_to((ROOT / 'audit-tools').resolve()):
            raise RuntimeError('Unexpected package verification workspace.')
        for folder, base in BASES.items():
            repo = ROOT / folder
            modified = [name for name in git(repo, 'diff', '--name-only', base, '-z').decode().split('\0') if name and source_file(name)]
            untracked = [name for name in git(repo, 'ls-files', '--others', '--exclude-standard', '-z').decode().split('\0') if name and source_file(name)]
            patch = git(repo, 'diff', '--binary', base, '--', *modified) if modified else b''
            entries[folder + '/changes.patch'] = patch
            check = Path(scratch) / folder
            check.mkdir()
            for name in modified:
                original = git(repo, 'show', base + ':' + name)
                file = check / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(original)
            patch_file = Path(scratch) / (folder + '.patch')
            patch_file.write_bytes(patch)
            if patch:
                subprocess.run(['git', 'apply', '--check', str(patch_file)], cwd=check, check=True, capture_output=True)
            for name in untracked:
                entries[folder + '/new-files/' + name] = (repo / name).read_bytes()
            manifest['source_files'][folder] = {
                name: hashlib.sha256((repo / name).read_bytes()).hexdigest() for name in modified + untracked
            }
    guide = ROOT / 'fims-v2' / 'docs' / 'ENROLLMENT-REVIEW-ROLLOUT-20261208.md'
    entries['WALKTHROUGH-AND-DEPLOYMENT.md'] = guide.read_bytes()
    for name in ['20261205_cluster_hierarchy.sql', '20261208_household_program.sql', '20261208_asset_prices.sql']:
        entries['prerequisites/' + name] = (ROOT / 'fims-v2' / 'prisma' / 'changes' / name).read_bytes()
    entries['VALIDATION.txt'] = ('Production build: passed\nAndroid bundle: passed\nMobile TypeScript: passed\n'
        + '\n'.join(line for text in [domain, api] for line in text.splitlines() if line.startswith('PASS '))).encode()
    entries['README.txt'] = ("Source delta release; not deployed.\nFor each repository, start at the base commit in manifest.json, "
        "run git apply --check changes.patch, apply that patch, then copy new-files contents into the repository root. "
        "Preserve local environment settings. Read WALKTHROUGH-AND-DEPLOYMENT.md before any production changes. "
        "Prerequisite SQL is included for installations missing earlier database upgrades. "
        "No live account or production data was changed by packaging.\n").encode()
    entries['manifest.json'] = json.dumps(manifest, indent=2, ensure_ascii=False).encode()
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in sorted(entries.items()):
            archive.writestr(name, data)
    with zipfile.ZipFile(target) as archive:
        assert archive.testzip() is None
        assert not any('.env' in Path(name).name or 'settings.json' in name for name in archive.namelist())
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    target.with_suffix('.zip.sha256').write_text(digest + '  ' + target.name + '\n', encoding='utf-8')
    print(json.dumps({'package': str(target), 'bytes': target.stat().st_size, 'entries': len(entries),
                      'source_files': {name: len(files) for name, files in manifest['source_files'].items()},
                      'patch_checks': 'passed against both base revisions', 'sha256': digest}, indent=2))

if __name__ == '__main__':
    main()
