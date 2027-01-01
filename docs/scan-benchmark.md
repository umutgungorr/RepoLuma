# CLI scan benchmark

Each project was scanned twice from the same checkout with the same dependency tree. The baseline was commit `5d4ccc1`. The fixes were merged in commit `9ccdc5b`. [RepoLuma PR #9](https://github.com/umutgungorr/RepoLuma/pull/9)

The measurements used Windows, Node.js 24.19.0, and npm 11.17.0. Axios, dotenv, and Koa used `npm ci` with a committed npm lockfile. The other projects used `npm install` and resolved their dependencies at measurement time. Both commands used `--omit=dev --ignore-scripts --no-audit --no-fund`.

| Project | Version | Files scanned | Findings | Possible secrets | Manifest hooks | Lockfile hooks | Exit code |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Axios](https://github.com/axios/axios/tree/5fbffd90be5d4bf87ca72e43652b7ad9582b78cd) | 1.23.0 | 843 | 90 → 68 | 41 → 34 | 17 → 2 | 5 → 5 | 1 → 1 |
| [body-parser](https://github.com/expressjs/body-parser/tree/3767560e6de1fa7f981590545d4b1190890f5391) | 2.4.0 | 489 | 30 → 7 | 0 → 0 | 23 → 0 | 0 → 0 | 1 → 1 |
| [Chalk](https://github.com/chalk/chalk/tree/96a79b9fd859b1d0b9e2d2a6ea53803262f22a7f) | 6.0.1 | 33 | 2 → 2 | 0 → 0 | 0 → 0 | 0 → 0 | 1 → 1 |
| [dotenv](https://github.com/motdotla/dotenv/tree/4c5450405612e4368e0d46d44da01942cf22a707) | 18.0.10 | 40 | 35 → 34 | 5 → 4 | 0 → 0 | 1 → 1 | 1 → 1 |
| [EJS](https://github.com/mde/ejs/tree/f40249b8a853cf52d39f7183bda8b494002f83d8) | 7.0.2 | 130 | 2 → 2 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 1 |
| [Express](https://github.com/expressjs/express/tree/2b40687138943154feb41dbf378b3c795db54c72) | 5.3.0 | 822 | 46 → 21 | 3 → 3 | 25 → 0 | 0 → 0 | 1 → 1 |
| [Fastify](https://github.com/fastify/fastify/tree/cacaf30e2d2b7e476baa06760ccf9aea4cd1d49a) | 6.0.0-rc.0 | 2,211 | 66 → 59 | 31 → 30 | 6 → 0 | 0 → 0 | 2 → 2 |
| [Formidable](https://github.com/node-formidable/formidable/tree/dfb4b6f2379a41a21dd677ae8032e62fded33847) | 3.5.6 | 386 | 19 → 16 | 12 → 9 | 0 → 0 | 1 → 1 | 2 → 2 |
| [Koa](https://github.com/koajs/koa/tree/716ad035e7774b43de280454721cc358acdfd8bf) | 3.3.1 | 519 | 33 → 32 | 4 → 4 | 2 → 1 | 0 → 0 | 1 → 1 |
| [node-semver](https://github.com/npm/node-semver/tree/10745038c12c6f98e0079b3f28365f28bf74f8e2) | 7.8.6 | 159 | 7 → 7 | 2 → 2 | 0 → 0 | 0 → 0 | 1 → 1 |
| **Total** | | **5,632** | **330 → 248** | **98 → 86** | **73 → 3** | **8 → 8** | |

Exit code `1` indicates findings to review. Exit code `2` indicates an incomplete scan. Fastify retained one encoding finding. Formidable retained one archive finding and two encoding findings.

## Reference scans

| Fixture | Files scanned | Findings | Possible secrets | Manifest hooks | Lockfile hooks | Exit code |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Express 5.3.0, Axios 1.23.0, esbuild 0.28.2 | 821 | 63 → 31 | 16 → 13 | 30 → 1 | 1 → 1 | 2 → 1 |
| Single Windows `node_modules/.bin` junction | 0 | 1 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 2 → 0 |

The original Express/Axios/esbuild install and a fresh install from the same lockfile using `npm ci --ignore-scripts` produced identical results. The remaining manifest hook was esbuild’s `postinstall`. The scan reported the 11.2 MiB `esbuild.exe` as a binary and excluded the test junction without reading its target.
