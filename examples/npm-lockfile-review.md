# Review npm install scripts in a pull request

Copy [the workflow](npm-lockfile-review.yml) to `.github/workflows/npm-lockfile-review.yml` in an npm project with a root `package-lock.json`. Open a pull request that changes the lockfile and look at the workflow run’s summary.

[Example pull request](https://github.com/umutgungorr/RepoLuma/pull/2) · [Verified Actions run](https://github.com/umutgungorr/RepoLuma/actions/runs/52854046755)

The workflow uses the PR base commit and GitHub's proposed merge commit. It reports a dependency when the proposed lockfile marks an install script and any of the following is true.

- The installed path is new.
- The name, version, resolved source or integrity value changed at that path.
- The install-script flag was added at that path.

The workflow reads committed lockfiles without installing dependencies or running their code. It reports both direct and transitive dependencies and keeps raw source URLs and integrity values out of the summary.

## Configuration

| Input | Default | Use |
| --- | --- | --- |
| `lockfile` | `package-lock.json` | Set a repository-relative path for a workspace or `npm-shrinkwrap.json`. Update the workflow path filter to match. |
| `fail-on-findings` | `false` | Use `'true'` to fail the check when entries need review. |
| `base` | PR base SHA | Override with a full commit SHA. |
| `head` | Workflow commit SHA | Override with a full commit SHA. |

Use Node.js 22.15 or later. Keep `fetch-depth: 0` so both commits are available. The action supports npm lockfile versions 2 and 3 and one lockfile per invocation. It relies on npm's `hasInstallScript` metadata. Missing metadata can hide an install hook. Unsupported or unreadable lockfiles fail the review. The summary displays up to 200 findings and the total count.

To run the same comparison locally from a trusted directory, use two lockfile snapshots.

```sh
node cli.cjs lock-diff ./before.json ./after.json --json
```

Use `-` for a snapshot that had no lockfile. Exit codes are `0` for no findings, `1` for findings and `2` for an incomplete check.
