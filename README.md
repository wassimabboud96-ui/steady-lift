# Steady

A free workout coach that tells you what to lift today and why. Skip a day, nothing breaks.

- Plain HTML, CSS and JavaScript, no build step. 3D exercise pictures use [three.js](https://threejs.org) (MIT, bundled in `lib/`).
- Works offline after the first visit.
- Your data stays on your device (browser storage). Nothing is sent anywhere. Use **Settings > Export backup** to keep a copy.

## Run locally

```
python -m http.server 8777
```

Then open http://localhost:8777/.

## License

MIT, see `LICENSE`.
