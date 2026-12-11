export function StringParser(str) {
  this.match = function (exp, all) {
    let temp = str.match(exp);
    if (!temp || temp.index !== 0) {
      return;
    }
    str = str.substring(temp[0].length);
    return (all ? temp : temp[0]);
  };
  this.matchDoctype = function () {
    const opening = /^<!DOCTYPE\s+/.exec(str);
    if (!opening) {
      return;
    }
    // Match quoted values, comments and processing instructions before individual delimiters.
    const tokens = /"[^"]*"|'[^']*'|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!--|<\?|["'[\]<>]/g;
    tokens.lastIndex = opening[0].length;
    let inSubset = false;
    for (let match; (match = tokens.exec(str));) {
      const token = match[0];
      if (token === '[' || token === ']') {
        inSubset = token === '[';
      } else if (!inSubset && token === '>') {
        const declaration = str.slice(0, tokens.lastIndex);
        str = str.slice(tokens.lastIndex);
        return declaration;
      } else if (token === '"' || token === "'" || token === '<!--' || token === '<?' || (!inSubset && token[0] === '<')) {
        return;
      }
    }
  };
  this.matchSeparator = function () {
    return this.match(/^(?:\s*,\s*|\s*|)/);
  };
  this.matchSpace = function () {
    return this.match(/^(?:\s*)/);
  };
  this.matchLengthUnit = function () {
    return this.match(/^(?:px|pt|cm|mm|in|pc|em|ex|%|)/);
  };
  this.matchNumber = function () {
    return this.match(/^(?:[-+]?(?:[0-9]+[.][0-9]+|[0-9]+[.]|[.][0-9]+|[0-9]+)(?:[eE][-+]?[0-9]+)?)/);
  };
  this.matchAll = function () {
    return this.match(/^[\s\S]+/);
  };
}
