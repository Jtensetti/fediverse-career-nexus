FROM ghcr.io/element-hq/synapse:v1.167.0@sha256:f71842bcef5d2b5e233944500f60ac1e11220425dccb125f8e1212ec25e3138a
RUN python -m pip install --no-cache-dir synapse-s3-storage-provider==1.7.0
COPY start.py /opt/nolto/start.py
USER 991:991
ENTRYPOINT ["python", "/opt/nolto/start.py"]
