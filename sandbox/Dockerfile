FROM node:20-slim

WORKDIR /srv

RUN apt-get update && \
    apt-get install -y --no-install-recommends libimage-exiftool-perl dnsutils && \
    rm -rf /var/lib/apt/lists/*

RUN useradd -m -s /bin/bash admin && \
    useradd -m -s /bin/bash developer && \
    echo "root:r0T%9vLp#2xKmQz@8wNfJ&5yBcHdA3" | chpasswd && \
    echo "admin:4dM!nXq7\$WpRtY@2sKvLzC9#jFbNhG6" | chpasswd

RUN mkdir -p /var/www/exports /var/www/images /var/www/chat-logs /var/www/resumes

COPY black.jpg /var/www/images/

COPY package.json ./
RUN npm install

COPY server.js ./

RUN chmod 700 /srv

RUN chown -R developer:developer /var/www

EXPOSE 4000

CMD ["node", "server.js"]
