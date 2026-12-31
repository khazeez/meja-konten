FROM node:24-slim AS dasar
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx next build && npm prune --omit=dev && mkdir -p /data/media && chown -R node:node /data /app/.next
ENV NODE_ENV=production
USER node
CMD ["npm", "start"]
