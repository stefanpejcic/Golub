# Updating

Golub keeps no state of its own, so an update never needs a migration: pull the new image and recreate the container.

```
docker compose pull golub
docker compose up -d golub
curl http://localhost:8080/healthz      # {"status":"ok","version":"0.3.0"}
```

- Pin an exact version (`0.3.0`) in production and update on purpose; `0.3` gets fixes automatically, `stable` follows every release.
- Releases and their changes are listed on [GitHub Releases](https://github.com/stefanpejcic/Golub/releases).
- Users stay signed in across updates as long as `GOLUB_SECRET_KEY` stays the same.
- To roll back, set the previous version and recreate the container.

Golub follows [semantic versioning](https://semver.org): `0.3.x` releases only fix things.

If something goes wrong after an update, see [Troubleshooting](Troubleshooting).
