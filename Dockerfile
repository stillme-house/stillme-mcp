FROM node:22-alpine
WORKDIR /app
COPY index.mjs package.json ./
USER node
ENTRYPOINT ["node", "index.mjs"]
