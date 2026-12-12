# The municipal detail keeps its own denominator and never enters the INE series.
suppressPackageStartupMessages(library(readxl))
suppressPackageStartupMessages(library(jsonlite))
input <- "data/audit/municipal"
out <- "public/data"
dir.create(out, showWarnings = FALSE, recursive = TRUE)
workbook <- function(file) {
  as.matrix(read_excel(file.path(input, file), col_names = FALSE,
                       col_types = "text", .name_repair = "minimal"))
}
numbers <- function(x) suppressWarnings(as.integer(x))
areas <- function(x) {
  ifelse(grepl("^(Ciudad de )?Madrid$|^Total$", x, ignore.case = TRUE), "m",
         ifelse(grepl("^[0-9]{2}\\.", x), paste0("d", substr(x, 1, 2)),
                ifelse(grepl("^[0-9]{3}\\.", x), paste0("b", substr(x, 1, 3)), NA)))
}
make_profile <- function(labels, counts) {
  stopifnot(length(labels) == length(counts), !anyNA(counts), !anyDuplicated(labels))
  stats::setNames(as.list(counts), labels)
}
communities <- c("Andalucía","Aragón","Canarias","Castilla y León","Castilla-La Mancha",
                 "Cataluña","Extremadura","Galicia","Comunidad Valenciana","País Vasco")
non_domestic <- c("Extranjero","No consta","No Consta","Total")
normalize_places <- function(labels) {
  aliases <- c("Castilla - León" = "Castilla y León",
               "Castilla - La Mancha" = "Castilla-La Mancha",
               "10  Castilla - La Mancha" = "Castilla-La Mancha",
               "Jaen" = "Jaén", "Leon" = "León",
               "Alacant" = "Alicante", "Castelló" = "Castellón")
  matches <- match(labels, names(aliases))
  labels[!is.na(matches)] <- unname(aliases[matches[!is.na(matches)]])
  labels
}
parse_year <- function(year) {
  old <- year == 2008
  region <- workbook(if (old) "2008-barrio-birth.xls" else sprintf("C141405%02d.xlsx", year %% 100))
  province <- workbook(if (old) "2008-prov-birth.xls" else sprintf("C141404%02d.xlsx", year %% 100))
  locate <- function(data, pattern) {
    found <- matrix(grepl(pattern, data, ignore.case = TRUE), nrow(data))
    which(found, arr.ind = TRUE)[1, ]
  }
  region_header <- locate(region, "^Distrito / Barrio$")
  province_header <- locate(province, "^Lugar de [Nn]acimiento$")
  profiles <- list()
  region_totals <- list()
  rows <- seq.int(region_header[1] + 1L, nrow(region))
  keys <- areas(region[rows, region_header[2]])
  for (i in seq_along(rows)) {
    if (is.na(keys[i])) next
    labels <- normalize_places(region[region_header[1], ])
    cols <- which(!is.na(labels) & seq_along(labels) > region_header[2] & !labels %in% non_domestic)
    counts <- numbers(region[rows[i], cols])
    stopifnot(length(cols) == 19L)
    if (startsWith(keys[i], "d")) {
      region_totals[[keys[i]]] <- sum(counts)
    } else {
      profiles[[keys[i]]] <- make_profile(labels[cols], counts)
    }
  }
  cols <- seq.int(province_header[2] + 1L, ncol(province))
  keys <- areas(province[province_header[1], cols])
  labels <- normalize_places(province[, province_header[2]])
  for (i in which(!is.na(keys) & startsWith(keys, "d"))) {
    counts <- numbers(province[, cols[i]])
    valid <- !is.na(labels) & !is.na(counts) & !labels %in% c(communities, non_domestic)
    stopifnot(sum(valid) == 52L, sum(counts[valid]) == region_totals[[keys[i]]])
    profiles[[keys[i]]] <- make_profile(labels[valid], counts[valid])
  }
  stopifnot(!is.null(profiles[["m"]]), sum(startsWith(names(profiles), "d")) == 21,
            sum(startsWith(names(profiles), "b")) >= 128)
  profiles
}
years <- c(2008, 2025, 2026)
data <- stats::setNames(lapply(years, parse_year), years)
write_json(data, file.path(out, "municipal.json"), auto_unbox = TRUE)
