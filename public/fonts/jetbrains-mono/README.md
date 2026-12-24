JetBrains Mono static font file (latin, weight 400 only), used for the encryption key and invite code.

To regenerate:

```
curl -sL -A "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36" "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400&display=swap"
# copy the woff2 URLs from the output, then:
curl -sL -o jetbrains-mono-latin-400.woff2 "<latin url>"
```
