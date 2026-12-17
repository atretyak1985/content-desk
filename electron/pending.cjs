// Decides which comments still wait for the owner's reply.
// A comment waits when someone else wrote it and no reply under it is the owner's.
// `thread` carries the chain of parent comments, so the reply draft sees the whole branch.
function pendingFromTree(tree, isMine, parents = []) {
  const out = [];
  for (const c of tree) {
    const children = c.children || [];
    const chain = [...parents, { author: c.authorName, text: c.text, mine: isMine(c) }];
    if (!isMine(c) && !children.some((ch) => isMine(ch) || hasMineDeep(ch, isMine))) {
      out.push({ comment: c, thread: chain });
    }
    out.push(...pendingFromTree(children, isMine, chain));
  }
  return out;
}

function hasMineDeep(c, isMine) {
  return isMine(c) || (c.children || []).some((ch) => hasMineDeep(ch, isMine));
}

module.exports = { pendingFromTree };
