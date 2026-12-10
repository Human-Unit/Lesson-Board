# Lesson Board

Real-time mathematical whiteboard. [Live application](https://lesson-board-diamond-dogs2.vercel.app).

## Local development

```sh
npm install
npm start
```

Open http://localhost:3000. Run `npm test` for existing logic tests. Frontend source was recovered from the v17 production deployment. The WebSocket server is a reconstructed compatible implementation based on earlier source; local runtime testing remains outstanding. The public board has temporary server memory and browser-local storage. External MathJax and icon assets require connectivity. See PRODUCT.md and DESIGN.md.
