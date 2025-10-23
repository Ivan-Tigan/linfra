# linfra

**Infrastructure as Code via XML**

Simple, declarative infrastructure deployment. Define your servers, projects, and files in XML, run `linfra up`, and watch it deploy.

## Features

- 🚀 **Simple XML DSL** - Human-readable infrastructure definitions
- 🔄 **Git Integration** - Clone and auto-update from repositories
- 🐳 **Docker Compose** - Automatic container orchestration
- 📦 **File Management** - Deploy configs, env files, and more
- ⚡ **Parallel Deployment** - Deploy multiple projects simultaneously
- 🔐 **SSH Authentication** - Password or key-based auth
- 📊 **Live Status Display** - Real-time deployment progress
- 🛠️ **Auto-Install** - Automatically installs Docker if missing

## Quick Start

### Installation

**Linux / macOS:**

```bash
curl -fsSL https://raw.githubusercontent.com/Ivan-Tigan/linfra/main/install.sh | sh
```

Or manually:

```bash
# Linux
curl -fsSL https://github.com/Ivan-Tigan/linfra/releases/latest/download/linfra-linux-x64 -o linfra
chmod +x linfra
sudo mv linfra /usr/local/bin/

# macOS (Intel)
curl -fsSL https://github.com/Ivan-Tigan/linfra/releases/latest/download/linfra-macos-x64 -o linfra
chmod +x linfra
sudo mv linfra /usr/local/bin/

# macOS (Apple Silicon)
curl -fsSL https://github.com/Ivan-Tigan/linfra/releases/latest/download/linfra-macos-arm64 -o linfra
chmod +x linfra
sudo mv linfra /usr/local/bin/
```

**Windows:**

Download from [releases](https://github.com/Ivan-Tigan/linfra/releases/latest) and add to PATH.

**From source:**

```bash
deno compile --allow-all --output linfra linfra.ts
```

### Create Infrastructure File

Create `infrastructure.xml`:

```xml
<server address="root@example.com" password="yourpass">
    <!-- Deploy Caddy reverse proxy -->
    <project
        repository="github.com/Ivan-Tigan/linfra-caddy"
        folder="~/caddy">
        <file path="Caddyfile">
        app.example.com {
            reverse_proxy localhost:3000
        }
        </file>
    </project>
    <!-- Deploy from Git repository -->
    <project
        repository="github.com/user/app"
        branch="main"
        folder="~/app"
        namespace="myapp">
        <file path=".env">
        DATABASE_URL=postgresql://localhost/db
        API_KEY=secret123
        </file>
    </project>
</server>
```

### Deploy

```bash
./linfra up --file infrastructure.xml
```

## XML Schema

### Server

```xml
<server address="user@host" password="optional">
    <!-- projects go here -->
</server>
```

- `address` - SSH connection string (user@host)
- `password` - Optional SSH password (if not using keys)

### Project

```xml
<project
    repository="github.com/user/repo"
    branch="main"
    folder="~/path"
    namespace="custom-namespace">
    <!-- files go here -->
</project>
```

- `repository` - Optional Git repository (github.com/user/repo or git@github.com:user/repo.git)
- `branch` - Git branch (default: main)
- `folder` - Deployment folder on server (required)
- `namespace` - Docker Compose project namespace (default: auto-generated from repo/folder)

### File

```xml
<file path="relative/path.txt">
file content here
</file>
```

- `path` - Path relative to project folder
- Content - File content (supports multiline)

## How It Works

1. **Parse** - Reads your infrastructure.xml
2. **Connect** - SSH into servers (installs Docker if needed)
3. **Deploy** - For each project:
   - Clone/pull Git repo (if specified)
   - Write files
   - Run `docker compose up -d --build --pull always`
4. **Monitor** - Live status updates in terminal

## Requirements

- **Local**: Deno runtime (if running from source), or download binary
- **Remote**: Linux server with SSH access
- Docker and Docker Compose (auto-installed if missing)

## License

## Contributing

PRs welcome! Please open an issue first for major changes.
