# Hosting at `open-garage.lukassiemers.com`

Same pattern as `lukassiemers.com`: Cloudflare terminates TLS and a
`cloudflared` tunnel carries traffic to a box at home. Nothing is
port-forwarded on the router.

```
visitor ──► Cloudflare edge (TLS) ──tunnel──► cloudflared ──► web (Caddy :80)
                                                               ├─ /api/* ──► api (:8080) ──► db (Postgres + pgvector)
                                                               └─ /*     ──► Angular static files
```

The web app and the API share a single hostname, so there's no CORS and no
second subdomain to manage.

## One-time setup

1. **Create a tunnel** in Cloudflare Zero Trust → Networks → Tunnels →
   *Create a tunnel* (type: cloudflared). Name it `open-garage`. Copy the
   token.
2. **Add a public hostname** to that tunnel:
   - Subdomain `open-garage`, domain `lukassiemers.com`
   - Service: `HTTP` → `web:80`

   Cloudflare creates the DNS record automatically.
3. **On the host** (e.g. the Raspberry Pi), clone the repo and create `.env`
   from `.env.example`: set a strong `POSTGRES_PASSWORD` and paste the
   `TUNNEL_TOKEN`.
4. **Start it** from the repo root:
   ```
   docker compose -f deploy/docker-compose.yml --env-file .env up -d --build
   ```
5. Check `https://open-garage.lukassiemers.com/api/health` → `{"status":"ok"}`.

## Notes

- **Raspberry Pi (arm64):** the .NET, Node, Caddy, pgvector and cloudflared
  images are all multi-arch, so building on the Pi works. A Pi 4 is fine for
  the API and a scoped dataset. Run embeddings and the LLM elsewhere
  (a cloud API, or Ollama on a stronger machine).
- **Updating:** `git pull` then re-run the `up -d --build` command above.
- **Alternative:** the Angular build is static and could go on Cloudflare
  Pages like the portfolio, with only the API behind the tunnel. That needs a
  separate API hostname and CORS, so the single-host setup above is simpler.
