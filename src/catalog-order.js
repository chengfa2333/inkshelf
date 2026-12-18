const NAME_COLLATOR = new Intl.Collator("zh-CN-u-co-pinyin", {
  numeric: true,
  sensitivity: "base",
});

function sortTitleFor(item) {
  return String(item?.sortTitle || "").trim() || String(item?.title || "");
}

function compareAuthors(left, right) {
  const leftAuthor =
    String(left.author || "").trim() || String(left.circle || "").trim();
  const rightAuthor =
    String(right.author || "").trim() || String(right.circle || "").trim();
  if (leftAuthor && !rightAuthor) {
    return -1;
  }
  if (!leftAuthor && rightAuthor) {
    return 1;
  }
  return (
    NAME_COLLATOR.compare(leftAuthor, rightAuthor) ||
    NAME_COLLATOR.compare(sortTitleFor(left), sortTitleFor(right))
  );
}

function sortCatalogItems(items, sort) {
  if (sort === "author") {
    items.sort(compareAuthors);
  } else if (sort === "name") {
    items.sort((left, right) =>
      NAME_COLLATOR.compare(sortTitleFor(left), sortTitleFor(right)),
    );
  } else if (sort === "updated") {
    items.sort((left, right) => Date.parse(right.updatedAt || 0) - Date.parse(left.updatedAt || 0));
  } else {
    items.sort((left, right) =>
      sortTitleFor(left).localeCompare(sortTitleFor(right), "zh-CN", {
        numeric: true,
        sensitivity: "base",
      }),
    );
  }
  return items;
}

module.exports = { NAME_COLLATOR, sortCatalogItems, sortTitleFor };
