# Releases

Use Conventional Commits for commit subjects and PR titles. On `main`,
`feat:` releases a minor version, `fix:` and `perf:` release a patch, and a
`BREAKING CHANGE:` footer releases a major version. Use `chore(site):` for
website-only changes so they stay out of future npm releases.

Leave the development version in `package.json` alone. The Release workflow
uses semantic-release to version the package, publish to npm, and create the
GitHub release. Check the run after pushing a release-triggering change.
