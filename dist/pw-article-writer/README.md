# PW Article Writer Plugin

This is a WordPress plugin that replaces the default editor with a Feishu-style Markdown editor.

## Features
1. **Markdown Support**: Full Markdown syntax support with live preview.
2. **File Import**: Import `.md` and `.docx` files. Word files are automatically converted to Markdown.
3. **Export**: Export documents as Markdown (`.md`) or PDF (`.pdf`).
4. **Modern UI**: Clean interface inspired by Feishu/Lark docs.

## Installation & Development

1. Navigate to the plugin directory:
   ```bash
   cd d:\Projects\MyBlog\Sakurairo\ArticleWriter
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Build the assets:
   ```bash
   npm run build
   ```
   For development with hot reload:
   ```bash
   npm start
   ```

4. Activate the plugin in WordPress Admin.
   - Go to Plugins and activate "PW Article Writer".
   - Create or Edit a Post. The default editor will be replaced by the PW Editor.

## Requirements
- WordPress 5.0+
- PHP 7.4+
- Node.js (for development)
