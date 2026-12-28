# deemix (Hardened Docker Image)

[![Build and Publish Docker Image](https://github.com/RazorDarkAMG/deemix/actions/workflows/docker.yml/badge.svg)](https://github.com/RazorDarkAMG/deemix/actions/workflows/docker.yml)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20me-FF5E5B?style=flat&logo=ko-fi&logoColor=white)](https://ko-fi.com/razoramg)

A clean, hardened, non-root (`1000:1000` by default, customizable e.g. `1000:100` for OpenMediaVault) multi-stage Docker build of [bambanah/deemix](https://github.com/bambanah/deemix) based on up-to-date `node:lts-alpine`, with patched Node.js dependencies and automated Trivy vulnerability scanning.

## Usage

### Docker

```bash
docker run -d \
  --name deemix \
  --user 1000:1000 \
  -p 6595:6595 \
  -v /path/to/config:/config \
  -v /path/to/downloads:/downloads \
  -e DEEMIX_SINGLE_USER=true \
  ghcr.io/razordarkamg/deemix:latest
```

### Docker Compose

```yaml
services:
  deemix:
    image: ghcr.io/razordarkamg/deemix:latest
    container_name: deemix
    restart: unless-stopped
    user: "1000:1000" # e.g. 1000:100 for OpenMediaVault
    ports:
      - "6595:6595"
    environment:
      - DEEMIX_SINGLE_USER=true
      - DEEMIX_HOST=0.0.0.0
    volumes:
      - ./config:/config
      - ./downloads:/downloads
```

## Security Highlights

- **Multi-stage `node:lts-alpine` build**: compiles from [bambanah/deemix](https://github.com/bambanah/deemix) sources and deploys only production runtime files.
- **Patched dependencies**: forces security overrides (`vite>=7.3.8`, `cross-spawn>=7.1.0`, `form-data>=4.0.4`, `shell-quote>=1.9.0`, and transitive CVE fixes) and strips build tools and package managers (`npm`/`corepack`/`yarn`) from the final image.
- **Non-root by default**: runs as non-root `1000:1000` (e.g. `1000:100` for OpenMediaVault).
- **CI verified**: every build is smoke-tested and scanned with Trivy (`CRITICAL,HIGH`) before publishing to GHCR.

## Credits

- Upstream project: [bambanah/deemix](https://github.com/bambanah/deemix) (GPL-3.0-only).
- Support my work: [Ko-fi](https://ko-fi.com/razoramg)
