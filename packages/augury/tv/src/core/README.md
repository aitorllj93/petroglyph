# @petroglyph/augury-tv

Augury Movies & TV Shows Feed and Aggregator

- General "Popularity, Now Playing, Top Rated..." feeds
- Content-based "Because you liked/watched X" feeds
- Where to watch & watch url fields
- Release dates, next episodes

## Flujo

1. Obtenemos las películas ya registradas dentro del vault.
2. Si no están aprovisionadas (no tienen external_ids) iniciamos el proceso de aprovisionamiento:
  - Buscamos en TMDB
  - Extraemos Content Details de TMDB
  - Mapeamos External Ids de CSV de WatchMode
  - Extraemos Where to Watch de WatchMode
  - Si son TV Shows, extraemos fechas y más info de TV Maze
3. Generamos Feeds de Movies y TV Series a partir de las listas de TMDB
4. Generamos las Feeds de Content-Based a partir del contenido registrado dentro del vault (fuera del directorio dinámico)
5. Creamos las entries nuevas en el directorio dinámico de feeds en el vault:
  - Extraemos Content Details de TMDB
  - Mapeamos External Ids de CSV de WatchMode
  - Extraemos Where to Watch de WatchMode
  - Si son TV Shows, extraemos fechas y más info de TV Maze

## Detalles a tener en cuenta

- Tanto el contenido estático (registrado) como el dinámico (feeds) usará el mismo [MovieSchema de Segha](https://raw.githubusercontent.com/aitorllj93/segha/refs/heads/main/schemas/catalog/json-schemas/es/MovieSchema.json)
- El contenido dinámico tendrá una propiedad extra `in_feeds` que aceptará los siguientes valores: `movies_now_playing`, `movies_popular`, `movies_top_rated`, `movies_upcoming`, `series_airing_today`, `series_on_the_air`, `series_popular`, `series_top_rated` o wikilinks apuntando a contenido ya existente (eg. `[[Her]]`). Las vistas se construirán en base a filtros/agrupaciones sobre dicha propiedad.
- Hacer uso de caché intensivo (mínimo 24h) para prevenir rate limiting en:
  - Content Details
  - Feeds
  - External IDs CSV
  - Where to Watch
  - TV Maze
  ...


## Providers

- `@petroglyph/augury-tv-tmdb`: Content Metadata
- `@petroglyph/augury-tv-watchmode`: Where to Watch
- `@petroglyph/augury-tv-tastedive`: Recommendations
- `@petroglyph/augury-tv-tvmaze`: TV Shows release dates
