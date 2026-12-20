# Security

## Supported versions

Only the latest release of `react-floating-windows` gets fixes.

## Reporting a problem

Please report security problems privately through [GitHub's security advisories](https://github.com/hazimalperata/react-floating-windows/security/advisories/new), not in a public issue. Include the version, what you did and what happened.

This is a spare-time project. I aim to answer within a week.

## What the library touches

- It runs in the page. It makes no network requests.
- It reads and writes `localStorage`, or the storage object you give it, only when the `persist` option is set, and only under the key you give it.
- During a drag it attaches listeners to the document. It removes them when the drag ends.
- It has no runtime dependencies.
- Every version on the `latest` tag is published from GitHub Actions with provenance, so you can check that the package on npm was built from this repository.
