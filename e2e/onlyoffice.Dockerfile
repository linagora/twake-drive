FROM onlyoffice/documentserver:9.4@sha256:e3da62a847b9a5d51a11f73cfea1d9c13c3be3809614490d4edddcf01dcf919b

# Generate fonts, themes and js caches once, when the image is built, instead of
# at every start of a new container. "true" skips the service restarts.
RUN documentserver-generate-allfonts.sh true
ENV GENERATE_FONTS=false
