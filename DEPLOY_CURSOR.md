# Deploy UMT Shop To CURSOR Hosting

## 1) Build Deploy Package
From project root:

```powershell
npm install
npm run build:web:cursor
```

This generates:
- `dist/` (static web build)
- `umtshop-cursor-deploy.zip` (ready upload package)

## 2) Upload To CURSOR Server
1. Login to your CURSOR hosting panel (File Manager).
2. Open your web root folder (`public_html`, `www`, or the folder your domain points to).
3. Delete old site files in that folder (if any).
4. Upload `umtshop-cursor-deploy.zip`.
5. Extract it in the same web root folder.

After extract, the root should contain `index.html`, `_expo/`, and `.htaccess`.

## 3) Verify
1. Open your CURSOR domain URL.
2. Refresh once with `Ctrl+F5`.
3. Check deep links (for example `/profile`, `/product/123`) to ensure routing works.

## 4) Re-deploy Updates
Every time you update app code:
```powershell
npm run build:web:cursor
```
Then re-upload the new zip and extract.

## Notes
- The script temporarily renames `metro.config.js` during export to avoid a Windows Expo/Metro loader issue, then restores it automatically.
- Keep Node.js LTS (20/22) for build stability.
