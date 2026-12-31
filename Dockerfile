FROM python:3.12-alpine

WORKDIR /app
COPY . /app

RUN addgroup -S qatra && adduser -S qatra -G qatra \
    && chown -R qatra:qatra /app
USER qatra

EXPOSE 8000
CMD ["python", "-m", "http.server", "8000"]
