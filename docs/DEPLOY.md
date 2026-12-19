# Deploying a public demo (free)

The repository contains a Render blueprint (`render.yaml`) and a Dockerfile that honours Render's `PORT`. A free Render web
service has 0.1 CPU and 512 MB of RAM, sleeps after 15 idle minutes and loses its local files on restart; that is fine for a demo
because all data is simulated. The server needs about 230 MB at its peak, so it fits.

## Deploy on Render
1. Push this repository to GitHub, then sign up at https://render.com with your GitHub account.
2. **New +** -> **Blueprint** -> choose the repository -> **Connect**. Render reads `render.yaml`.
3. When asked for `EMO_ADMIN_PASSWORD`, type a strong private password (10+ characters, upper-case letter and a digit). Do not share it.
4. Click **Apply**. The first build installs Qiskit and takes several minutes. Watch the logs until you see `started v2.5.0`.
5. Your URL is shown at the top of the service page: `https://<service-name>.onrender.com`. Open it: you should see the sign-in page with a
   purple **Try the live demo (no password)** button.
6. Put that URL into the repository's **About -> Website** field and into the hackathon form.

What the blueprint sets: production mode with generated secrets, one worker, demo mode on, optimiser limited to 8 junctions and p <= 2
(the free CPU is about ten times slower than a laptop), 120 write requests per minute per IP.

## Keep it awake for judges
A sleeping service needs about a minute to wake up on the first visit. To avoid that, create a free monitor at https://uptimerobot.com that
requests `https://<service-name>.onrender.com/healthz` every 5 minutes. Render gives 750 free instance hours per month, which covers one
service running all month. Check Render's current free-plan terms before relying on this.

## Fallback 1: static simulator on GitHub Pages
Settings -> Pages -> Deploy from a branch -> `main` / `(root)`. After a couple of minutes the offline simulator is at
`https://<user>.github.io/<repo>/standalone/orchestrator-standalone.html`. It has no login, optimiser or backend, but the full ambulance demo runs.

## Fallback 2: Hugging Face Spaces (Docker)
Create a Space with the Docker SDK, push this repository to it, and put `app_port: 8000` in the Space's README front matter.
Set the same environment variables as in `render.yaml` as Space secrets.

## Security notes for a public demo
* The demo account is a limited dispatcher: it cannot manage users or read the audit log, and its password is random and never shown.
* Demo mode is off unless `EMO_DEMO_MODE=1`. Never enable it on a deployment with real data.
* Rate limits, the optimiser limits and the body-size cap stay active.
