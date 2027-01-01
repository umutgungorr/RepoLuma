<h1 align="center">
  <img src="docs/icons/128.png" width="38" height="38" alt="" align="absmiddle">
  RepoLuma
</h1>

<p align="center">
  Use the RepoLuma GitHub Action to see which npm dependencies gained install scripts before you approve a pull request.
</p>

<p align="center">
  <strong><a href="https://github.com/marketplace/actions/repoluma-npm-lockfile-review">GitHub Marketplace</a></strong> ·
  <a href="#github-action">GitHub Action</a> ·
  <a href="#quick-start">CLI</a> ·
  <a href="https://umutgungorr.github.io/RepoLuma/lockfile.html">Compare lockfiles</a> ·
  <a href="https://umutgungorr.github.io/RepoLuma/">Browser demo</a> ·
  <a href="https://github.com/umutgungorr/RepoLuma/releases/latest">Download</a> ·
  <a href="KURULUM.md">Türkçe</a>
</p>

<p align="center">
  <a href="https://github.com/umutgungorr/RepoLuma/actions/workflows/test.yml"><img src="https://github.com/umutgungorr/RepoLuma/actions/workflows/test.yml/badge.svg?branch=main" alt="Tests on main"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-22.15%2B-365b44" alt="Node.js 22.15 or later"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-475987" alt="MIT license"></a>
</p>

## GitHub Action

Review the Action summary before approving a PR. RepoLuma compares committed npm lockfiles and lists new or changed dependencies marked with install scripts, including dependencies that gained the marker without a version change. The Action runs without installing packages.

npm 12 skips unapproved dependency install scripts by default and lists the packages it skipped. Approvals live in `allowScripts` in your project’s `package.json`. Use the Action summary to see what changed in the PR before deciding what to approve. [npm 12 install script documentation](https://docs.npmjs.com/cli/v12/commands/npm-install-scripts/)

<a href="https://github.com/umutgungorr/RepoLuma/pull/2">
  <img src="assets/npm-lockfile-review.gif" width="760" alt="Example PR #2 adds hasInstallScript to a fictional dependency. RepoLuma's Actions summary lists node_modules/example-native-addon version 1.0.0 as added.">
</a>

[GitHub Marketplace](https://github.com/marketplace/actions/repoluma-npm-lockfile-review) · [Example PR](https://github.com/umutgungorr/RepoLuma/pull/2) · [Actions run](https://github.com/umutgungorr/RepoLuma/actions/runs/52854046755)

If your PR workflow already checks out full Git history and sets up Node.js 22.15 or later, add the RepoLuma step.

```yaml
- uses: umutgungorr/RepoLuma@17e546c649434ae026d20d19b8e1552ab320bc99 # v0.4.0
```

For a new workflow, save the example below as `.github/workflows/npm-lockfile-review.yml`. Open a PR that changes your root `package-lock.json`, then open the workflow run summary.

<details>
<summary><strong>Copy the workflow</strong></summary>

```yaml
name: Review npm install scripts

on:
  pull_request:
    paths:
      - package-lock.json

permissions:
  contents: read

jobs:
  lockfile:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: '24'
          package-manager-cache: false
      - uses: umutgungorr/RepoLuma@17e546c649434ae026d20d19b8e1552ab320bc99 # v0.4.0 lockfile action
```

[View YAML](examples/npm-lockfile-review.yml) · [Setup and limits](examples/npm-lockfile-review.md)

</details>

## Quick start

<p align="center">
  <a href="https://umutgungorr.github.io/RepoLuma/#results">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/report-en-dark.png">
      <img src="assets/report-en.png" width="760" alt="Sample report for a fictional npm package. RepoLuma flags an install script in package.json and environment access alongside networking in setup.js.">
    </picture>
  </a>
</p>

In the [sample project](https://umutgungorr.github.io/RepoLuma/#results), `postinstall` calls `setup.js`. That file mentions both an environment variable and a network request. The next question is **what does the request actually send?** RepoLuma tells you where to look. The match alone cannot establish a leak.

See before-and-after CLI results from ten npm projects and an Express/Axios/esbuild reference install. [Scan benchmark](docs/scan-benchmark.md)

[Open the browser demo](https://umutgungorr.github.io/RepoLuma/) for a sample report or a public GitHub review. To scan a local folder or archive, use Node.js 22.15 or later and run this from a trusted working directory. Replace the last argument with the full path to scan.

```sh
npx repoluma scan "/path/to/project"
```

This runs RepoLuma from npm without adding it to the target project's dependencies. Use `npx.cmd` on Windows if PowerShell blocks `npx`.

<details>
<summary><strong>Use a fixed release</strong></summary>

Pin the npm version with `npx repoluma@0.4.1 scan "/path/to/project"`. The earlier v0.4.0 build is also available as a fixed [GitHub release archive](https://github.com/umutgungorr/RepoLuma/releases/tag/v0.4.0).

</details>

<details>
<summary><strong>Run from source or use the CLI offline</strong></summary>

Clone or extract the source once. The CLI requires no runtime dependencies or network access to scan local files.

```sh
git clone https://github.com/umutgungorr/RepoLuma.git
cd RepoLuma
node cli.cjs scan tests/guard.test.cjs
```

The first scan uses a test fixture with synthetic inputs. Expect exit code `1` and these findings.

```text
[secret] guard.test.cjs
[network] guard.test.cjs:18
[pipe] guard.test.cjs:38
```

The flagged command is a string in a test. Comments and examples can trigger the same rules as executable code. [Test fixture](tests/guard.test.cjs#L38)

</details>

## Scan your own files

Keep RepoLuma separate from the project you’re reviewing. Run these commands from the RepoLuma directory with your own paths.

```sh
node cli.cjs scan ../download.zip
node cli.cjs scan ../my-project --json
node cli.cjs watch ../incoming
```

On Windows, double-click **Tara.cmd** for one scan or **Izle.cmd** to watch a folder. Both prompt for a path in Turkish. The CLI also accepts `--tr`.

| Finding | What to check |
| --- | --- |
| `hook` or `lockHook` | Read the npm install script and the file it calls. A lockfile can flag a package before you install it. |
| `network` | Check the destination and payload of the request. Does it include anything read from the environment? |
| `pipe` | Read the downloaded script before passing it to a shell. |
| `secret` | Remove the value before sharing. Revoke and replace any key already exposed. |
| `binary` | Verify the origin of the compiled file. RepoLuma cannot inspect its behavior. |

The CLI excludes npm’s generated `node_modules/.bin` links and reports other skipped links as incomplete. Recognized compiled files are reported as `binary` even when they exceed the text size limit.

**Watch mode** checks for changes three seconds after each pass. Stop it with Ctrl+C. It cannot pause installation or prevent execution. For a build, run a fresh scan first.

### Use with a coding assistant

Codex, Claude Code and Gemini CLI can run the same command when they have terminal access and permission to read the target. Give the assistant the target path and the command above. For example, ask it to run RepoLuma before installing dependencies, skip execution of target code and summarize findings by file and line. This check runs when invoked.

## Use in a build

Put this in a trusted shell script before the build step. It stops on findings and on incomplete scans.

```sh
node /tools/RepoLuma/cli.cjs scan ./incoming || exit $?
```

| Exit | Meaning |
| --- | --- |
| `0` | No rule matched in the scanned files. This does not guarantee safety. |
| `1` | Findings need review. |
| `2` | The scan was incomplete or the input was invalid. |

## Browser and Git

<details>
<summary><strong>Review a public GitHub repository or a local folder</strong></summary>

In the [web app](https://umutgungorr.github.io/RepoLuma/), enter `owner/repo` and click **Review**. The report links to the inspected commit on the default branch. The GitHub API receives the repository name and object IDs without a token or cookies. Anonymous rate limits apply.

To keep the whole session offline, open `docs/index.html` from a local copy and choose **Check my folder offline**. The browser reads the selected files locally.

</details>

<details>
<summary><strong>Block accidental pastes on GitHub and Gist</strong></summary>

1. Download and extract the [source ZIP](https://github.com/umutgungorr/RepoLuma/archive/refs/heads/main.zip).
2. Open `chrome://extensions` or `edge://extensions` and enable developer mode.
3. Choose **Load unpacked**, select the `docs` folder containing `manifest.json`, then refresh GitHub or Gist.

The extension checks pasted and dropped text, some form submissions and dropped filenames. It can miss file-picker uploads, autosaved drafts and custom submission flows. The hosted demo cannot block a paste on another site.

</details>

<details>
<summary><strong>Check staged files before committing</strong></summary>

From a trusted Git working tree, run `node /path/to/RepoLuma/staged.cjs` for a single check. Append `--install` to install a pre-commit hook in that repository. The installer refuses to overwrite an existing hook or custom hooks path.

The hook checks the staged versions of changed files. Suspected secrets, sensitive filenames, files over 2 MiB and read errors block the commit. It does not scan history.

</details>

<details>
<summary><strong>Coverage, limits and privacy</strong></summary>

| Mode | Scope |
| --- | --- |
| CLI | 5,000 files, 12,000 filesystem entries, depth 45, 2 MiB per text file and 64 MiB total including archive expansion. Includes installed files under `node_modules`. |
| ZIP, JAR, VSIX | Stored or Deflate entries read in memory. Up to 16 MiB compressed, 20 MiB expanded and 2,000 entries. Encrypted, nested or unsupported archives can produce an incomplete result. |
| Browser folder | 500 UTF-8 files, 2 MiB each and 20 MiB total. Skips common generated folders including `node_modules`. |
| Public GitHub review | File tree and up to eight selected files of 192 KiB each from one default-branch commit. Other branches and release downloads are outside the review. |

The CLI skips Git metadata, common media and temporary downloads. It does not follow symlinks, fetch missing dependencies or query vulnerability databases. The terminal shows 60 findings. Use `--json` for the full report.

Local checks do not upload file contents. Reports omit matched secret values but may include private filenames or package names. Review reports before sharing them.

</details>

## Contributing

[First contribution](https://github.com/umutgungorr/RepoLuma/issues/1) · [Technical walkthrough on DEV](https://dev.to/umutgungor/what-can-run-when-you-install-a-nodejs-project-3ob6)

[Report a missed detection or false positive](https://github.com/umutgungorr/RepoLuma/issues/new?template=detection.yml) with a small, fictional example. Keep real credentials out of issues and pull requests.

Run `npm test` with Git installed. The [tests](tests/) use disposable directories, synthetic values and simulated GitHub responses.

[MIT license](LICENSE)
