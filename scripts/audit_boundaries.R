# Run with Rscript after extracting each INE ZIP into seccionado_YEAR under downloads.
suppressPackageStartupMessages(library(sf))

args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 2) {
  stop("Usage: Rscript scripts/audit_boundaries.R DOWNLOADS AUDIT_DIRECTORY")
}
downloads <- args[1]
audit_dir <- args[2]
output <- file.path(audit_dir, "boundaries")
dir.create(output, recursive = TRUE, showWarnings = FALSE)

observed_sections <- function(path) {
  connection <- gzfile(path)
  on.exit(close(connection))
  data <- jsonlite::fromJSON(paste(readLines(connection, warn = FALSE), collapse = ""),
                             simplifyVector = FALSE)
  lapply(data, function(rows) names(Filter(function(row) {
    !is.null(row[["Total"]])
  }, rows[names(rows) != ""])))
}

modern_keys <- observed_sections(file.path(audit_dir, "annual-census", "69211.json.gz"))
padron_keys <- observed_sections(file.path(audit_dir, "padron-continuo", "rel.json.gz"))
padron_keys <- padron_keys[as.integer(names(padron_keys)) >= 2007]
vintages <- c(2007:2026)
previous <- NULL
summary <- lapply(vintages, function(year) {
  files <- list.files(file.path(downloads, paste0("seccionado_", year)),
                      pattern = "\\.shp$", recursive = TRUE, full.names = TRUE, ignore.case = TRUE)
  if (length(files) > 1) {
    files <- files[grepl("Pen.nsula", basename(files), ignore.case = TRUE)]
  }
  if (length(files) != 1L) stop("Expected a single mainland shapefile for ", year)

  layer <- st_read(files, quiet = TRUE)
  names(layer) <- toupper(names(layer))
  # st_read may keep the active geometry column under a format-specific name.
  st_geometry(layer) <- "GEOMETRY"
  if (!"CUSEC" %in% names(layer)) {
    layer$CUSEC <- paste0(layer$PROVMUN, layer$DISTRITO, layer$SECCION)
  }
  madrid <- layer[startsWith(layer$CUSEC, "28079"), "CUSEC"]
  stopifnot(!anyDuplicated(madrid$CUSEC), all(st_is_valid(madrid)))
  madrid <- st_transform(madrid, 25830)
  keys <- madrid$CUSEC

  previous_keys <- if (is.null(previous)) character() else previous$CUSEC
  common <- intersect(keys, previous_keys)
  same_geometry <- if (length(common)) {
    current <- madrid[match(common, keys), ]
    earlier <- previous[match(common, previous_keys), ]
    matches <- st_equals(current, earlier)
    sum(vapply(seq_along(matches), function(i) i %in% matches[[i]], logical(1)))
  } else 0
  previous <<- madrid

  paths <- file.path(output, paste0(year, ".geojson"))
  st_write(st_transform(madrid, 4326), paths, delete_dsn = TRUE, quiet = TRUE,
           layer_options = c("RFC7946=YES", "COORDINATE_PRECISION=7"))
  plain <- file(paths, "rb")
  compressed <- gzfile(paste0(paths, ".gz"), "wb", compression = 9)
  writeBin(readBin(plain, "raw", n = file.info(paths)$size), compressed)
  close(plain)
  close(compressed)
  unlink(paths)

  y <- as.character(year)
  census <- modern_keys[[y]]
  padron <- padron_keys[[y]]
  data.frame(
    year = year,
    sections = length(keys),
    census_missing_shapes = if (is.null(census)) NA_integer_ else length(setdiff(census, keys)),
    shapes_missing_census = if (is.null(census)) NA_integer_ else length(setdiff(keys, census)),
    padron_missing_shapes = if (is.null(padron)) NA_integer_ else length(setdiff(padron, keys)),
    shapes_missing_padron = if (is.null(padron)) NA_integer_ else length(setdiff(keys, padron)),
    added_codes = if (length(previous_keys)) length(setdiff(keys, previous_keys)) else NA_integer_,
    retired_codes = if (length(previous_keys)) length(setdiff(previous_keys, keys)) else NA_integer_,
    same_code_different_geometry = if (length(previous_keys)) length(common) - same_geometry else NA_integer_
  )
})
write.csv(do.call(rbind, summary), file.path(output, "joins.csv"), row.names = FALSE, na = "")
