# linfra - Infrastructure as Code CLI

A Deno-based CLI tool for deploying infrastructure defined in XML format.

## Features

- Deploy multiple projects to remote servers via SSH
- Automatic git clone/pull for each project
- Docker Compose orchestration with custom namespaces
- Environment variable management per project
- Caddy reverse proxy configuration
- Support for password-based and key-based SSH authentication

## Installation

```bash
cd linfra
deno task build
```

This will create an executable `linfra` binary.

## Usage

```bash
# Deploy using default infrastructure.xml
./linfra up

# Deploy using custom XML file
./linfra up --file spec1.xml
```

## XML Structure

```xml
<server address="user@host" password="optional_password">
    <caddy>
    domain.com {
        reverse_proxy localhost:3000
    }
    </caddy>

    <project
        repository="github.com/user/repo"
        branch="main"
        folder="~/projects/repo/main"
    >
ENV_VAR=value
ANOTHER_VAR=value2
    </project>
</server>
```

## Requirements

- Deno 2.0+
- `sshpass` (if using password authentication)
- Remote server must have:
  - Git
  - Docker & Docker Compose
  - Caddy (optional, for reverse proxy)

## How It Works

1. Parses the infrastructure XML file
2. For each server:
   - Connects via SSH (with password or SSH key)
   - For each project:
     - Clones or pulls the git repository
     - Writes environment variables to `.env` file
     - Runs `docker compose up` with a unique namespace
   - Deploys Caddy configuration (if provided)

## Example

See `spec1.xml` for a complete example configuration.
