FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir -p /data && chown node:node /data
COPY server/reminders ./server/reminders
COPY src/features/shows/progress.ts src/features/shows/schedule.ts ./src/features/shows/
ENV HOST=0.0.0.0 PORT=8787 REMINDER_DB=/data/reminders.sqlite
USER node
EXPOSE 8787
CMD ["node", "server/reminders/main.ts"]
