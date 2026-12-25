Plus Jakarta Sans variable font files (latin + latin-ext, weight axis 200-800), the app's UI font.

To regenerate:

```
curl -sL -A "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36" "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@200..800&display=swap"
# copy the woff2 URLs from the output, then:
curl -sL -o plus-jakarta-sans-latin-wght.woff2 "<latin url>"
curl -sL -o plus-jakarta-sans-latin-ext-wght.woff2 "<latin-ext url>"
```
