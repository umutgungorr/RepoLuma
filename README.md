# RepoLuma

**Review downloaded code before you use it.** RepoLuma checks files, folders and ZIP archives locally. It reports installation scripts, likely secrets and code patterns worth reading, with a location and a suggested next step.

**[Türkçe kullanım kılavuzu](KURULUM.md)** · MIT · Node.js 22.15+ · No npm install required

## Quick start

Use a trusted copy of RepoLuma, separate from the project being inspected.

```sh
git clone https://github.com/umutgungorr/RepoLuma.git
cd RepoLuma
node cli.cjs scan ../download.zip
node cli.cjs scan ../my-project
node cli.cjs watch ../incoming
```

On Windows, double-click **Tara.cmd** for a single scan or **Izle.cmd** to monitor one folder. Paste a path at the prompt. These launchers use Turkish. The CLI selects English or Turkish automatically and accepts `--tr`.

### Example finding

```text
[hook] download.zip!/package/package.json:4
  An npm install hook may run. Inspect scripts and the files they call.
```

Review the package before installation. A script can be legitimate. A nearby environment read and network call do not prove data was sent. Comments and test fixtures can match too, including the fixtures in this repository.

### Before a build

Run a fresh scan from your trusted build configuration before starting your existing build. For example, in a shell script:

```sh
node /tools/RepoLuma/cli.cjs scan ./incoming || exit $?
```

| Exit | Meaning |
| --- | --- |
| 0 | No rules matched within the supported scope. This cannot establish safety. |
| 1 | Findings require review. |
| 2 | Incomplete scan or input error. Check skipped items and limits. |

Add `--json` to **scan** for a machine-readable report. The CLI does not install dependencies, execute the target, remove files or transmit results. Paths can contain private information. Review reports before sharing them.

**Watch** performs an initial scan and checks file metadata every three seconds after each pass, reusing unchanged results. Use a small dedicated incoming folder. Stop with Ctrl+C. This is a notification tool. It cannot intercept installs, guarantee detection of transient changes or prevent a program from running. Scan before installing or running code.

### What gets checked

- Local source and configuration, including installed files in `node_modules`. The CLI looks for likely secrets, environment access, network calls, elevated privileges and downloaded scripts.
- npm package scripts, external dependency sources and the first flagged install script in each supported lockfile. No automatic downloads or vulnerability database queries.
- Ordinary ZIP, VSIX and JAR entries, in memory only. Supports stored and Deflate data. Rejects encrypted files, archive links, unsafe paths, ZIP64 and unsupported entries. Nested archives are reported as incomplete.
- Up to 5,000 inspected files, 12,000 filesystem entries, depth 45 and a 64 MiB total read budget including ZIP expansion. Each text file is limited to 2 MiB. Each archive is limited to 16 MiB compressed, 20 MiB expanded and 2,000 entries. The human report shows 60 findings. Git metadata, common media and temporary downloads are excluded. Symlinks and unsupported data can make the result incomplete.

## Browser and Git tools

- **Offline folder check** — Open `docs/index.html` in Chrome or Edge, choose **Check my folder offline**, and select your own project folder. Browser file selection can be labelled “Upload”. Folder checks use local File objects only. Never select a home directory or a browser profile.
- **Public project review** — Enter `owner/repo` and select **Review**. Only this action makes requests to api.github.com. A sample report uses fictional fixtures. Read the evidence links before making decisions.
- **Extension** — Load the `docs` folder in developer mode on `chrome://extensions` or `edge://extensions`. Refresh GitHub or Gist. Open the extension to check that the current tab responds. A normal website cannot activate paste protection on GitHub.
- **Git CLI** — From a trusted Git working tree, run `node "/absolute/path/to/RepoLuma/staged.cjs"` to check the staged snapshot once. Append `--install` for a persistent pre-commit hook in this repository. Requires Node.js 22+ and Git. The installer refuses to replace an existing hook or custom hooksPath. Existing tracked files are checked in full when staged. Files over 2 MiB stop a commit. Check the size limit before installing.

## How to read results

The public review pins the default branch commit, reads its tree and selects up to eight small UTF-8 files. The checks look for installation hooks, elevated privileges, remote execution patterns, environment reads and network calls. The last two can occur together in legitimate applications. The scanner does not trace data flow. It never validates credentials, executes projects or opens binaries. It does not inspect a chosen branch, release download, history, dependencies or every file. A result with zero signals does not establish safety.

The paste guard runs on the main frame of github.com and gist.github.com. It inspects plain text during paste and drop, selected text fields on ordinary form submissions, and names of files pasted or dropped. It cannot cover typing sent by JavaScript, drafts saved before submission, file picker uploads, other extensions, arbitrary encodings or running programs. It skips password inputs. The local Git hook can be bypassed and does not protect previous commits. Keep GitHub push protection enabled. If a real secret has been shared, revoke and replace it at its provider.

## Privacy and limits

- Folder and paste checks do not send contents over the network or persist matches. Local reports show filenames. The Git hook prints categories and paths to stderr. Paths can themselves contain sensitive information. Avoid sharing them. No clipboard-read permission is requested.
- The GitHub API receives the repository name, tree/blob identifiers and normal connection metadata. No GitHub token or cookies are sent. Only scan public projects. Anonymous API quotas can interrupt a review.
- Browser folder checks accept up to 500 UTF-8 files of up to 2 MiB each, with a 20 MiB total cap and 60 displayed findings. Common generated folders, archives and binary formats are skipped. No local report copy button is provided.
- The sample and remote reports can be copied manually. No automatic sharing. No analytics or third-party fonts.

## Development

Run `npm test` with Node.js 22.15+ and Git. The tests use temporary directories, a disposable Git repository, fake values and simulated HTTP responses. The extension and static website share the source in `docs/`. When reporting false positives, use a minimal synthetic example. Never post real credentials in an issue.

[GitHub push protection](https://docs.github.com/en/code-security/concepts/secret-security/push-protection) · [Git hooks](https://git-scm.com/docs/githooks) · [GitHub REST limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) · [npm scripts](https://docs.npmjs.com/cli/v11/using-npm/scripts/)
