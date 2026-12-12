csv <- "sku,Amount,Amount,Amount.1\nA-01,10,25,5\n"
repaired <- read.csv(text = csv)
literal <- read.csv(text = csv, check.names = FALSE)

print(names(repaired))
# [1] "sku"      "Amount"   "Amount.2" "Amount.1"

print(data.frame(
  position = seq_along(literal),
  source = names(literal),
  imported = names(repaired),
  first_row = unlist(literal[1L, ], use.names = FALSE)
))

stopifnot(
  identical(names(repaired), c("sku", "Amount", "Amount.2", "Amount.1")),
  identical(names(literal), c("sku", "Amount", "Amount", "Amount.1")),
  identical(literal[["Amount"]], 10L),
  identical(literal[[3L]], 25L),
  identical(literal[[4L]], 5L),
  identical(repaired[["Amount.2"]], 25L)
)
