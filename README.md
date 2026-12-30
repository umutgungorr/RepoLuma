# RepoLuma

RepoLuma checks downloaded code before you run it. It scans files, folders and ZIP archives locally for npm install scripts, possible API keys and signs that a file reads environment variables and makes network requests.

[Türkçe kullanım kılavuzu](KURULUM.md) · [Download ZIP](https://github.com/umutgungorr/RepoLuma/archive/refs/heads/main.zip) · [MIT license](LICENSE)

## Try it

Use Node.js 22.15 or later. There are no packages to install.

```sh
git clone https://github.com/umutgungorr/RepoLuma.git
cd RepoLuma
node cli.cjs scan tests/guard.test.cjs
```

The last command scans one of RepoLuma’s own tests. Expect two findings and exit code `1`.

```text
[network] guard.test.cjs:18
[pipe] guard.test.cjs:31
```

On [line 31](tests/guard.test.cjs#L31), the flagged command is a string in a test. RepoLuma reads the text without executing it. A match alone cannot tell you whether a command runs or a key leaves your machine.

## Check a download

Keep RepoLuma separate from the project you’re inspecting. Run these commands from the RepoLuma directory, replacing the paths with your own.

```sh
node cli.cjs scan ../download.zip
node cli.cjs scan ../my-project --json
node cli.cjs watch ../incoming
```

`watch` scans once, then checks for changes three seconds after each pass. Leave the terminal open and press Ctrl+C to stop. It does not pause an installation. Run a fresh scan before you install or build.

On Windows, double-click **Tara.cmd** to scan once or **Izle.cmd** to watch a folder. Both prompt for a path in Turkish. The CLI also accepts `--tr`.

### Read a finding

If you see `[hook] download.zip!/package/package.json:4`, open the manifest inside the archive at line 4. Look up the command in `scripts` and read the file it calls. For example, if `postinstall` calls `setup.js`, check which environment variables that file reads and where any requests go.

The CLI reads supported ZIP entries in memory. It also checks installed files under `node_modules`, external package sources and the first install-script flag in each supported npm lockfile. It never fetches missing dependencies or queries a vulnerability database.

### Use the result in a build

To stop a shell script when a scan finds something or cannot finish, put this before the build step in a trusted script.

```sh
node /tools/RepoLuma/cli.cjs scan ./incoming || exit $?
```

| Exit code | Meaning |
| --- | --- |
| `0` | No rule matched within the scan’s scope. This does not establish safety. |
| `1` | Review the reported findings. |
| `2` | The scan was incomplete or the input was invalid. Check the reported paths and limits. |

## Browser and Git

**Browser.** Open `docs/index.html` locally in Chrome or Edge. Choose **Check my folder offline** to inspect local files. For a public GitHub repository, enter `owner/repo` and click **Review**. Only the remote review contacts GitHub. It sends the repository name and object IDs without a token or cookies. Anonymous API limits apply.

<details>
<summary>See the built-in sample report</summary>

![The fictional weather-kit project has an install script in package.json and environment and network access in setup.js.](assets/report-en.png)

</details>

**Paste protection.** In `chrome://extensions` or `edge://extensions`, enable developer mode and load `docs/` as an unpacked extension. Refresh GitHub or Gist. The extension can block likely secrets in pasted or dropped text and some form submissions. It checks dropped filenames only. File-picker uploads, autosaved drafts and custom submission flows can escape these checks.

**Before a commit.** In a trusted Git working tree, run `node /path/to/RepoLuma/staged.cjs` to check the staged versions of changed files for secrets. Add `--install` to install a pre-commit hook there. It refuses to overwrite an existing hook or custom hooks path. Files over 2 MiB block the commit. The hook does not scan history.

<details>
<summary>Scan limits and privacy</summary>

| Mode | Scope |
| --- | --- |
| CLI | 5,000 files, 12,000 filesystem entries, depth 45, 2 MiB per text file and 64 MiB total including archive expansion |
| ZIP, JAR, VSIX | Stored or Deflate entries, 16 MiB archive, 20 MiB expanded, 2,000 entries. Encrypted, nested or unsupported archives can produce an incomplete result. |
| Browser folder | 500 UTF-8 files, 2 MiB each, 20 MiB total. Skips common generated folders, including `node_modules`. |
| Public GitHub review | Default branch at one commit, file tree and up to eight selected files of 192 KiB each. Release downloads and other branches are outside the review. |

The CLI skips Git metadata, common media and temporary downloads. It does not follow symlinks. The terminal shows the first 60 findings. Use `node cli.cjs scan ./incoming --json` for the full report.

Local checks do not upload files or print matched secret values. Reports can contain private filenames and package names. Read them before sharing. If a real key was exposed, revoke it with the provider and issue a replacement.

</details>

## Contributing

Run `npm test` with Git installed. For a missed detection or false positive, [open an issue](https://github.com/umutgungorr/RepoLuma/issues) with a minimal example, the rule name and the result you expected. Use invented values throughout.
