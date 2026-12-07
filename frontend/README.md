# React + TypeScript + Vite

## Backend API and employee authentication

Set `VITE_API_BASE_URL` to the NestJS API base URL, including `/api/v1`. For a
local backend using its default port, copy `.env.example` to `.env.local` and
adjust the URL if needed. Vite reads this value at startup; restart the dev
server after changing it. The backend's `FRONTEND_ORIGIN` must allow the
frontend origin.

The sign-in screen requires the organization slug, employee email, and
password. The access token is kept in tab-scoped `sessionStorage` and is
validated with `/auth/me` after a page reload. It is cleared on sign-out or an
authenticated `401`. Passwords are never stored. Browser storage is accessible
to scripts running in the page, so this is not equivalent to an HttpOnly cookie;
the backend currently provides bearer-token authentication rather than a
cookie-based session.

Run the frontend checks with `npm run build`, `npm run lint`, and `npm test`.

## Production static build

The deployment platform must provide `VITE_API_BASE_URL` in the frontend build
environment. Set it to the public HTTPS backend base URL including `/api/v1`;
this value is public and is embedded in the browser bundle. Never put passwords,
tokens, database URLs, or other secrets in `VITE_*` variables.

From this directory, the production build commands are:

```sh
npm ci
npm run build
```

Vite reads `.env.production` when building in production mode. For local
reference, `.env.production.example` shows the expected key; replace its
placeholder before use. Local `.env.production` files are ignored. In hosted
builds, prefer the platform's environment-variable configuration. Publish the
resulting `dist/` directory as a static site and configure the backend CORS
`FRONTEND_ORIGIN` to the exact HTTPS site origin.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
