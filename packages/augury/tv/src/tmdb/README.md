# @petroglyph/augury-tv-tmdb

TMDB SDK & Adapter for Augury TV

## Endpoints

### Append To Response

`append_to_response` is an easy and efficient way to append extra requests to any top level namespace. The movie, TV show, TV season, TV episode and person detail methods all support a query parameter called `append_to_response`. This makes it possible to make sub requests within the same namespace in a single HTTP request. Each request will get appended to the response as a new JSON object.

`https://api.themoviedb.org/3/movie/11?append_to_response=videos,images`

### Multi

#### Search

Use multi search when you want to search for movies, TV shows and people in a single request.

`https://api.themoviedb.org/3/search/multi`

### Genres

#### Movies Genres

Get the list of official genres for movies.

`https://api.themoviedb.org/3/genre/movie/list`

#### TV Shows Genres

Get the list of official genres for TV shows.

`https://api.themoviedb.org/3/genre/tv/list`

### Movies Lists

#### Now Playing

Get a list of movies that are currently in theatres.

`https://api.themoviedb.org/3/movie/now_playing`

#### Popular

Get a list of movies ordered by popularity.

`https://api.themoviedb.org/3/movie/popular`

#### Top Rated

Get a list of movies ordered by rating.

`https://api.themoviedb.org/3/movie/top_rated`

#### Upcoming

Get a list of movies that are being released soon.

`https://api.themoviedb.org/3/movie/upcoming`

### Movies

#### Search

Search for movies by their original, translated and alternative titles.

`https://api.themoviedb.org/3/search/movie`

#### Details

Get the top level details of a movie by ID.

`https://api.themoviedb.org/3/movie/{movie_id}`

#### Images

Get the images that belong to a movie.

`https://api.themoviedb.org/3/movie/{movie_id}/images`

#### Videos

`https://api.themoviedb.org/3/movie/{movie_id}/videos`

#### Similar

Get the similar movies based on genres and keywords.

`https://api.themoviedb.org/3/movie/{movie_id}/similar`

#### Recommendations

`https://api.themoviedb.org/3/movie/{movie_id}/recommendations`

### TV Series Lists

#### Airing Today

Get a list of TV shows airing today.

`https://api.themoviedb.org/3/tv/airing_today`

#### On The Air

Get a list of TV shows that air in the next 7 days.

`https://api.themoviedb.org/3/tv/on_the_air`

#### Popular

Get a list of TV shows ordered by popularity.

`https://api.themoviedb.org/3/tv/popular`

#### Top Rated

Get a list of TV shows ordered by rating.

`https://api.themoviedb.org/3/tv/top_rated`

### TV Series

#### Search

Search for TV shows by their original, translated and also known as names.

`https://api.themoviedb.org/3/search/tv`

#### Details

Get the details of a TV show.

`https://api.themoviedb.org/3/tv/{series_id}`

#### External IDs

Get a list of external IDs that have been added to a TV show. Useful because TVMaze requires imdb_id or tvdb_id. Try to avoid this, we can use WatchMode's Title ID Map info when available (it already provides IMDB ID).

`https://api.themoviedb.org/3/tv/{series_id}/external_ids`

#### Images

Get the images that belong to a TV series.

`https://api.themoviedb.org/3/tv/{series_id}/images`

#### Videos

Get the videos that belong to a TV show.

`https://api.themoviedb.org/3/tv/{series_id}/videos`

#### Similar

Get the similar TV shows.

`https://api.themoviedb.org/3/tv/{series_id}/similar`

#### Recommendations

`https://api.themoviedb.org/3/tv/{series_id}/recommendations`

### TV Seasons

#### Details

Query the details of a TV season.

`https://api.themoviedb.org/3/tv/{series_id}/season/{season_number}`

#### Images

Get the images that belong to a TV season.

`https://api.themoviedb.org/3/tv/{series_id}/season/{season_number}/images`

#### Videos

Get the videos that belong to a TV season.

`https://api.themoviedb.org/3/tv/{series_id}/season/{season_number}/videos`


### TV Episodes

#### Details

Query the details of a TV episode.

`https://api.themoviedb.org/3/tv/{series_id}/season/{season_number}/episode/{episode_number}`

#### Images

Get the images that belong to a TV episode.

`https://api.themoviedb.org/3/tv/{series_id}/season/{season_number}/episode/{episode_number}/images`

#### Videos

Get the videos that belong to a TV episode.

`https://api.themoviedb.org/3/tv/{series_id}/season/{season_number}/episode/{episode_number}/videos`
