# Compare two data frames in the same column order. Do not print source labels.
header_positions <- function(before, after) {
  stopifnot(is.data.frame(before), is.data.frame(after))
  a <- unname(names(before))
  b <- unname(names(after))
  if (!length(a) || length(a) != length(b) || anyNA(a) || anyNA(b))
    stop("Expected the same positive column count with no NA names.")
  data.frame(
    position = seq_along(a),
    changed = a != b,
    repeated_source = duplicated(a),
    repeated_import = duplicated(b)
  )
}

# A fictional example, not a read of your data.
demo_csv <- "Gross amount,Gross.amount,Gross.amount.1\n10,20,30\n"
demo_before <- read.csv(text = demo_csv, check.names = FALSE)
demo_after <- read.csv(text = demo_csv)
demo_report <- header_positions(demo_before, demo_after)
print(demo_report)
stopifnot(
  identical(names(demo_after), c("Gross.amount.2", "Gross.amount", "Gross.amount.1")),
  identical(which(demo_report$changed), 1L),
  !any(demo_report$repeated_source),
  !any(demo_report$repeated_import),
  identical(demo_after[["Gross.amount"]], 20L),
  identical(demo_after[["Gross.amount.2"]], 10L)
)
