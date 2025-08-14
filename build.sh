一、 保存镜像到本地文件
docker save "ghcr.io/cross-rs/x86_64-unknown-linux-musl:0.2.5" -o cross-x86_64-unknown-linux-musl.tar
xz -z cross-x86_64-unknown-linux-musl.tar


二、恢复镜像
docker load -i cross-x86_64-unknown-linux-musl.tar

