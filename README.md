# Community Volunteer Connect (CVCS)

Website **and** installable phone app (PWA) in one project.

## Run
1. Install Node.js 22.5 or newer (needed for built-in SQLite).
2. In this folder: `npm install` then `npm start`
3. Open http://localhost:3000

## Use it as an app
Open the site on your phone (same Wi-Fi: `http://<your-computer-IP>:3000`, or after deploying with HTTPS) then
Chrome: menu -> *Install app* / Safari: Share -> *Add to Home Screen*.
Note: installing needs HTTPS when not on localhost, so deploy to Render, Railway, Fly.io, etc. for real use.

## Accounts
| Role | Login |
|---|---|
| Admin | admin@cvcs.bt / admin123 (set `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars to change; takes effect on a fresh database) |
| Organizer (demo) | org@demo.bt / demo123 |
| Community | register in the app |

Set `JWT_SECRET` to a long random string before deploying (see `.env.example`).

## Structure
```
server.js         Express API + SQLite database + auth
public/index.html page shell        public/style.css  design (light/dark)
public/app.js     all screens       public/sw.js + manifest.json + icon.svg  = installable app
```
