function revealStage() {
  const id = location.hash.slice(1);
  const stage = id ? document.getElementById(id) : null;
  for (let node = stage; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) {
      node.open = true;
    }
  }
}

addEventListener('hashchange', revealStage);
revealStage();

const districtScope = document.getElementById('district-scope');
districtScope?.addEventListener('change', () => {
  const row = districtScope.selectedOptions[0];
  document.getElementById('scope-description').textContent = row.dataset.scope;
  document.getElementById('scope-coverage').textContent =
    '投開票所 ' + row.dataset.stations + ' 個，村里 ' + row.dataset.villages + ' 個。';
});
