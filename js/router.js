function splitPath(path) {
  return path.split('/').filter(Boolean);
}

function matchRoute(path, routes) {
  const pathParts = splitPath(path);

  for (const route of routes) {
    const routeParts = splitPath(route.path);

    if (routeParts.length !== pathParts.length) {
      continue;
    }

    const params = {};
    let matched = true;

    for (let i = 0; i < routeParts.length; i += 1) {
      if (routeParts[i].startsWith(':')) {
        try {
          params[routeParts[i].slice(1)] = decodeURIComponent(pathParts[i]);
        } catch {
          return null;
        }
      } else if (routeParts[i] !== pathParts[i]) {
        matched = false;
        break;
      }
    }

    if (matched) {
      return { route, params };
    }
  }

  return null;
}

function currentPath() {
  return location.hash.slice(1) || '/';
}

function navigate(path) {
  location.hash = path;
}

function markActiveLinks(path) {
  document.querySelectorAll('nav a[data-link]').forEach((link) => {
    if (link.getAttribute('href').slice(1) === path) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function initRouter(routes, notFoundView) {
  const render = () => {
    const path = currentPath();
    const match = matchRoute(path, routes);

    if (match) {
      match.route.view(match.params);
    } else {
      notFoundView();
    }

    markActiveLinks(path);
    window.scrollTo(0, 0);
  };

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-link]');

    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) {
      return;
    }

    event.preventDefault();
    navigate(link.getAttribute('href').slice(1));
  });

  window.addEventListener('hashchange', render);
  render();
}
