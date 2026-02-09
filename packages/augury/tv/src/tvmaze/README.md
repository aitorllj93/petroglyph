# @petroglyph/augury-tv-tvmaze

TVMaze SDK & Adapter for Augury TV

## Endpoints

### Show Lookup

If you already know a show's thetvdb or IMDB ID, you can use this endpoint to find this exact show on TVmaze. If the given ID can be matched, a HTTP 301 redirect to the show's URL will be returned. Otherwise, a HTTP 404 is sent.

`https://api.tvmaze.com/lookup/shows?tvrage=:id or /lookup/shows?imdb=tt0944947`
