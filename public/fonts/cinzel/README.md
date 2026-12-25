Cinzel variable font files (latin + latin-ext, weight axis 400-700), the app's display font.

To regenerate:

```
curl -sL -A "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36" "https://fonts.googleapis.com/css2?family=Cinzel:wght@400..700&display=swap"
# copy the woff2 URLs from the output, then:
curl -sL -o cinzel-latin-wght.woff2 "<latin url>"
curl -sL -o cinzel-latin-ext-wght.woff2 "<latin-ext url>"
```
