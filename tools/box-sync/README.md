# Private Box sync

Sync starts off. Existing Box data stays in the browser. Use a trusted device and a current browser with HTTPS, Web Crypto, IndexedDB, Web Locks and site storage enabled. Keep a separate JSON backup in a safe place. That download contains readable gameplay data.

## Connecting devices

1. For a new connection, start on the device that already has your Box. Under **Box sync**, select **Create new**. To connect to an existing encrypted Box, choose **Pair device** and use its pairing code. The service determines which setup fields appear.
2. After the first successful sync, choose **Show pairing code**. Transfer the code privately to the other device. Store it like a recovery key. Never send it in chat, a URL, an issue or a screenshot.
3. Open the same site on the second device, choose **Pair device**, paste the code, and complete any device-specific authorization. A new browser or a separately installed home-screen app may have its own storage and need pairing again.
4. Check that both show **Synced** before closing them. **Auto-sync** is on by default after pairing. The page checks on load, focus, and reconnect, and while visible every 8 seconds with the relay or 30 seconds with GitHub. A save schedules a write after about 0.6 seconds.

Turn off **Auto-sync** on the Box sync card to use the last saved copy in this browser. A sync already underway can finish. Opening the site, returning to it and editing data will no longer start a sync. Choose **Box sync → Sync now** to send local changes and check for updates once. Turning auto-sync back on also checks for updates. Tabs sharing the same browser storage share this preference. Other devices can choose independently.

## What syncs

Both storage options sync Pokémon, Candy, Friendship Levels, Bag ingredients and cooking settings. The relay sends them together. GitHub sync uses separate encrypted files and also supports ratings, a private fieldbook and progress. The site does not import directly from Pokémon Sleep or RaenonX.

| File in the private GitHub repository | Contents | Direction |
| --- | --- | --- |
| `box-v1.enc` | Pokémon and their saved builds, including any recorded measurements | Both ways |
| `candy-v2.enc` | Candy counts by family | Both ways |
| `friendship-v2.enc` | Friendship Levels | Both ways |
| `inventory-v2.enc` | Bag ingredients | Both ways |
| `cooking-v2.enc` | Dish levels, Area Bonuses and pot capacity | Both ways |
| `ratings-v1.enc` | Completed rating comparisons for saved Pokémon | Both ways |
| `fieldbook-v1.enc` | Historical results and ratings | Read-only in the site |
| `progress-v1.enc` | Favorites and checked training tasks | Both ways |

Refresh the website on each device before syncing. The first successful sync of an older Box authenticates the original file and publishes all five categories together in one commit. The pairing code stays the same. Old tabs cannot read the new roster. Refresh those tabs to resume syncing. Git history retains the previous encrypted copy.

Each sync checks repository access and reads one directory tree for the file versions. Only changed categories need new ciphertext. A new device downloads the current files. A missing cache or a simultaneous edit can require additional reads. The browser keeps encrypted copies of the fieldbook’s rating groups and synced rating comparisons in IndexedDB. If the browser evicts the cache, use **Sync now** to load it again. Revoking GitHub access is detected on the next sync. Disconnect on a device before giving it to someone else.

Editing the Box or ticking a task leaves the saved fieldbook unchanged. A new Box does not generate a fieldbook. Without one, the Pokédex, local Box editing, local ingredient estimates and Box training suggestions are still available.

Language, filters and undo history stay on each device. The relay also leaves favorites and checked tasks on the device. Downloaded Box backups cover the five Box categories. Protect your pairing code and keep separate, private backups of the encrypted files.

GitHub sync merges independent changes across categories and treats each dish level, Area Bonus and pot capacity as a separate setting. When edits overlap, sync pauses. Review the differences and download both copies before choosing a version for the conflicting categories and settings. Other changes merge automatically. When the devices have no verified baseline in common, the choice applies to the entire Box. A restored local backup also becomes an edit. An open editor or unsaved Bag can defer an incoming update.

**Disconnect this device** removes the link, credentials and encrypted rating caches from this browser and clears the read-only fieldbook from memory. The local Box, favorites, checked tasks and encrypted cloud files are kept. Other paired devices and copies of the pairing code remain authorized. To change a compromised key, disconnect all devices and create a fresh sync destination from a trusted, backed-up copy. Revoke any affected GitHub tokens separately. Losing all devices and the code makes the encrypted copy unrecoverable.

## Static site with private GitHub storage

The static configuration uses the GitHub REST API directly from the browser. Each owner opts in separately.

- Use a dedicated, initialized **private** repository with no collaborators, Pages, workflows, or other applications that need access. Creating it with a README initializes the default branch. Keep the website's own repository separate.
- Create a fine-grained personal access token per device. Limit repository access to that one repository and grant **Contents → Read and write** plus GitHub's required metadata access. Choose a suitable expiration. Enter it only on the trusted site. The pairing code carries the repository name and a shared encryption key. Each device supplies its own token.
- The site never writes `fieldbook-v1.enc`. GitHub retains encrypted history and can see repository and commit metadata, file sizes and timing. Removing the latest file does not erase its history. For an expired token, save the pairing code, disconnect, and pair again with a fresh token.
- A public, renamed, inaccessible, or read-only destination is rejected. The client checks repository metadata before writes and uses the file SHA for single-file updates. Multiple Box changes publish together through a fast-forward commit based on the verified tree.

## Same-origin relay

Node.js 22.13 or later with `node:sqlite` is sufficient. Run behind a trusted HTTPS gateway with a dedicated origin. Serve a clean copy of the site's static assets. Keep the database and the key file outside that tree. For a single Box, generate the service key once in a new private directory. The following commands run from the repository root with absolute paths supplied in the environment.

```sh
umask 077
mkdir -p "$SYNC_DIR"
node -e "const fs=require('node:fs'),c=require('node:crypto');fs.writeFileSync(process.env.SYNC_KEY_FILE,c.randomBytes(32).toString('base64url'),{mode:0o600,flag:'wx'})"
HOST=127.0.0.1 PORT=3000 node tools/box-sync/server.cjs
```

Export `SITE_DIR`, `SYNC_DIR` and `SYNC_KEY_FILE` first. Enter the service key through **Create new** on the first device. The relay verifies this access key. The browser generates a separate encryption key. Use the same site for each device. The relay overrides the static configuration at `/box-sync-config.json`. Its SQLite database stores ciphertext and a revision number. Disable request header and body logging at the gateway. Back up the database privately.

`SYNC_PREVIEW=1` is only for a temporary environment where a private gateway already authenticates the owner on every route. It replaces the file key with a separate random access key per new Box. It allows creating storage namespaces, so never expose this mode publicly. A private preview and a production site have separate browser storage and destinations.

## Security boundary

The browser uses AES-256-GCM with a new random 96-bit nonce per write. Each device keeps the link encrypted in IndexedDB with a local non-exportable key. The current Box, up to three Box backups, favorites and checked tasks remain readable in this browser's local storage. Only use trusted profiles and trusted site code. Scripts on the same origin can access browser data, including other projects hosted under the same GitHub Pages hostname. For isolation from other projects use a dedicated trusted origin. Server access, file size and update times remain visible to the storage provider. Encryption cannot guarantee availability or prevent a provider from removing old data.

Run `node --test --test-concurrency=1 tests/*.test.cjs` with Node.js 22.13 or later. Tests use synthetic data, loopback servers and a simulated GitHub API.
