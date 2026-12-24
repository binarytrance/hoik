FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY public ./public
# Mount a permanent disk at /data, or lists are lost on every redeploy.
ENV NODE_ENV=production DB_FILE=/data/lists.db PORT=8080
EXPOSE 8080
CMD ["node", "--no-warnings", "server.js"]
