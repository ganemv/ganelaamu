(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;

  /* ---------------------------------------------------------------- theme */

  var isDark = function () {
    return root.getAttribute('data-theme') === 'dark';
  };
  var syncThemeButtons = function () {
    var dark = isDark();
    doc.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      button.setAttribute('aria-pressed', dark ? 'true' : 'false');
      button.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    });
  };
  syncThemeButtons();

  doc.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var dark = isDark();
      var mode = dark ? 'light' : 'dark';
      root.setAttribute('data-theme', mode);
      try {
        localStorage.setItem('ganelaamu-theme', mode);
      } catch (error) {
        /* ignore */
      }
      syncThemeButtons();
    });
  });

  /* ---------------------------------------------------------------- settings menu */

  var settingsMenu = doc.getElementById('settings-menu');
  var settingsButton = doc.querySelector('.top-settings-btn');
  if (settingsMenu && settingsButton && !('popover' in HTMLElement.prototype)) {
    settingsMenu.hidden = true;
    settingsButton.addEventListener('click', function () {
      settingsMenu.hidden = !settingsMenu.hidden;
    });
    doc.addEventListener('click', function (event) {
      if (!settingsMenu.hidden && !settingsMenu.contains(event.target) && !settingsButton.contains(event.target)) {
        settingsMenu.hidden = true;
      }
    });
    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') settingsMenu.hidden = true;
    });
  }
  if (settingsMenu) {
    settingsMenu.querySelectorAll('[data-island]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (typeof settingsMenu.hidePopover === 'function' && settingsMenu.matches(':popover-open')) {
          settingsMenu.hidePopover();
        }
        settingsMenu.hidden = true;
      });
    });
  }

  /* ---------------------------------------------------------------- stories */

  var storyDataEl = doc.getElementById('ganelaamu-stories');
  var storyList = [];
  try {
    storyList = JSON.parse(storyDataEl ? storyDataEl.textContent || '[]' : '[]');
  } catch (error) {
    storyList = [];
  }
  var storyInitials = function (name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2).map(function (part) { return part[0] || ''; }).join('').toUpperCase() || '?';
  };
  var storyViewer = doc.getElementById('story-viewer');
  var storySection = doc.querySelector('.stories-section');
  var storyAddBtn = doc.querySelector('[data-story-add]');
  var storyComposer = doc.getElementById('story-composer-modal');
  var storyIndex = -1;
  var storyTimer = null;

  try {
    var savedStories = JSON.parse(localStorage.getItem('ganelaamu-stories-v1') || '[]');
    if (savedStories.length) storyList = savedStories.concat(storyList);
  } catch (error) {
    /* ignore unreadable local stories */
  }

  function syncPremiumStories(premium) {
    if (!storySection) return;
    if (!premium && !storyList.length) {
      storySection.classList.add('is-hidden');
      return;
    }
    storySection.classList.remove('is-hidden');
    if (storyAddBtn) storyAddBtn.classList.toggle('is-hidden', !premium);
  }
  syncPremiumStories(doc.documentElement.getAttribute('data-premium') === 'true');
  doc.addEventListener('premium-ready', function (event) {
    syncPremiumStories(Boolean(event.detail && event.detail.premium));
  });

  function addStoryTile(story) {
    var scroll = doc.querySelector('.stories-scroll');
    if (!scroll || !storyAddBtn) return;
    var button = doc.createElement('button');
    button.type = 'button';
    button.className = 'story-item';
    button.setAttribute('data-story', story.id);
    button.setAttribute('role', 'group');
    button.setAttribute('aria-roledescription', 'slide');
    button.setAttribute('aria-label', (storyList.length) + ' of ' + storyList.length + ': ' + story.name);
    button.innerHTML = '<span class="story-ring"><span class="story-avatar">' +
      (story.avatar ? '<img src="' + escapeAttr(story.avatar) + '" alt="">' : escapeHtml(storyInitials(story.name))) +
      '</span></span><span class="story-name">' + escapeHtml(story.name) + '</span>';
    scroll.insertBefore(button, storyAddBtn);
    if (storySection) storySection.setAttribute('data-story-count', String(storyList.length));
  }

  function renderStory() {
    if (!storyViewer || storyIndex < 0) return;
    var story = storyList[storyIndex];
    if (!story) return;
    var image = storyViewer.querySelector('[data-story-image]');
    if (story.image) {
      image.src = story.image;
      image.alt = story.caption;
      image.classList.remove('is-hidden');
    } else {
      image.removeAttribute('src');
      image.classList.add('is-hidden');
    }
    storyViewer.querySelector('[data-story-avatar]').innerHTML = story.avatar
      ? '<img src="' + escapeAttr(story.avatar) + '" alt="">'
      : escapeHtml(storyInitials(story.name));
    storyViewer.querySelector('[data-story-name]').textContent = story.name;
    storyViewer.querySelector('[data-story-caption]').textContent = story.caption + (story.island ? ' · ' + story.island : '');
    storyViewer.querySelector('[data-story-progress]').innerHTML = storyList
      .map(function (_, index) { return '<i' + (index === storyIndex ? ' class="is-active"' : '') + '></i>'; })
      .join('');
  }

  function scheduleStory() {
    if (storyTimer) window.clearTimeout(storyTimer);
    storyTimer = window.setTimeout(nextStory, 6000);
  }

  function openStory(id) {
    if (!storyViewer || !storyList.length) return;
    var found = storyList.findIndex(function (story) { return story.id === id; });
    storyIndex = found < 0 ? 0 : found;
    storyViewer.classList.remove('is-hidden');
    renderStory();
    scheduleStory();
  }

  function closeStory() {
    if (!storyViewer) return;
    storyViewer.classList.add('is-hidden');
    if (storyTimer) window.clearTimeout(storyTimer);
    storyIndex = -1;
  }

  function nextStory() {
    if (!storyList.length) return;
    storyIndex = (storyIndex + 1) % storyList.length;
    renderStory();
    scheduleStory();
  }

  doc.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-story]');
    if (trigger) {
      openStory(trigger.getAttribute('data-story'));
      return;
    }
    if (event.target.closest('[data-story-add]')) {
      if (storyComposer) storyComposer.classList.remove('is-hidden');
      return;
    }
    if (event.target.closest('[data-story-next]')) {
      nextStory();
      return;
    }
    if (event.target.closest('[data-story-close]')) {
      if (storyComposer && storyComposer.contains(event.target)) storyComposer.classList.add('is-hidden');
      else closeStory();
    }
  });
  doc.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (storyComposer && !storyComposer.classList.contains('is-hidden')) {
      storyComposer.classList.add('is-hidden');
      return;
    }
    if (storyViewer && !storyViewer.classList.contains('is-hidden')) closeStory();
  });

  var storyComposerForm = doc.getElementById('story-composer-form');
  if (storyComposerForm) {
    storyComposerForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var fileInput = doc.getElementById('story-image');
      var file = fileInput && fileInput.files && fileInput.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) return;
      var reader = new FileReader();
      reader.onload = function () {
        var story = {
          id: 'story-' + Date.now(),
          name: 'You',
          avatar: String(reader.result),
          image: String(reader.result),
          caption: doc.getElementById('story-caption').value.trim() || 'New story',
          island: ''
        };
        storyList.unshift(story);
        try {
          localStorage.setItem('ganelaamu-stories-v1', JSON.stringify(storyList));
        } catch (error) {
          /* storage may be full */
        }
        addStoryTile(story);
        syncPremiumStories(doc.documentElement.getAttribute('data-premium') === 'true');
        storyComposerForm.reset();
        storyComposer.classList.add('is-hidden');
        openStory(story.id);
      };
      reader.readAsDataURL(file);
    });
  }

  doc.addEventListener('stories-loaded', function (event) {
    var incoming = (event.detail && event.detail.stories) || [];
    if (!incoming.length) return;
    var scroll = doc.querySelector('.stories-scroll');
    if (scroll) scroll.querySelectorAll('[data-story]').forEach(function (node) { node.remove(); });
    storyList = incoming.concat(storyList.filter(function (story) { return String(story.id).indexOf('story-') === 0; }));
    storyList.forEach(addStoryTile);
    syncPremiumStories(doc.documentElement.getAttribute('data-premium') === 'true');
  });

  doc.addEventListener('shops-loaded', function (event) {
    var grid = doc.getElementById('stores-profile-grid');
    if (!grid) return;
    var shops = (event.detail && event.detail.shops) || [];
    grid.innerHTML = shops.map(function (shop) {
      var name = shop.name || shop.title || 'Shop';
      var slug = shop.slug || shop.id || '';
      var logo = shop.logo_url || shop.logo || shop.image_url || '';
      return '<a class="store-profile-card" href="/shop/?s=' + encodeURIComponent(slug) + '">' +
        '<span class="store-profile-avatar">' + (logo ? '<img src="' + escapeAttr(logo) + '" alt="" loading="lazy">' : escapeHtml(name.slice(0, 2).toUpperCase())) + '</span>' +
        '<span>' + escapeHtml(name) + '</span>' +
        '</a>';
    }).join('');
  });

  /* ---------------------------------------------------------------- search hint */

  var searchLabels = doc.querySelectorAll('[data-search-label]');
  if (searchLabels.length) {
    var hintWords = ['iphone', 'chicken', 'book', 'chocolate', 'detergent', 'juice', 'potato', 'milk', 'tea', 'fruit', 'oil', 'rice'];
    var hintIndex = 0;
    window.setTimeout(function () {
      window.setInterval(function () {
        hintIndex = (hintIndex + 1) % hintWords.length;
        searchLabels.forEach(function (label) {
          label.textContent = 'Search ' + hintWords[hintIndex];
        });
      }, 2600);
    }, 6000);
  }

  /* ---------------------------------------------------------------- top bar */

  var topbar = doc.querySelector('[data-topbar]');
  if (topbar) {
    var syncTopbar = function () {
      if (window.scrollY > 8) topbar.classList.add('is-shown');
      else topbar.classList.remove('is-shown');
    };
    syncTopbar();
    window.addEventListener('scroll', syncTopbar, { passive: true });
  }

  /* Hide the bottom bar on downward scroll; the scroll-state query handles this where it applies. */
  var bottomNav = doc.querySelector('.mobile-bottom-nav');
  if (bottomNav) {
    var lastNavY = window.scrollY;
    window.addEventListener('scroll', function () {
      if (bottomNav.contains(doc.activeElement)) {
        bottomNav.classList.remove('is-scroll-hidden');
        lastNavY = window.scrollY;
        return;
      }
      var y = Math.max(0, Math.min(window.scrollY, doc.documentElement.scrollHeight - window.innerHeight));
      if (y === lastNavY) return;
      bottomNav.classList.toggle('is-scroll-hidden', y > lastNavY && y > bottomNav.offsetHeight);
      lastNavY = y;
    }, { passive: true });
  }

  /* ---------------------------------------------------------------- menus */

  var azButton = doc.querySelector('[data-disclosure="az"]');
  if (azButton) {
    var azLabel = azButton.getAttribute('data-az-label') || azButton.textContent.trim();
    azButton.setAttribute('data-az-label', azLabel);
  }

  doc.querySelectorAll('[data-disclosure]').forEach(function (button) {
    var key = button.getAttribute('data-disclosure');
    var panel = doc.querySelector('[data-panel="' + key + '"]');
    if (!panel) return;
    button.addEventListener('click', function () {
      var open = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', open ? 'false' : 'true');
      if (open) panel.classList.add('is-hidden');
      else panel.classList.remove('is-hidden');
      if (key === 'az') {
        button.textContent = open
          ? button.getAttribute('data-az-label')
          : 'Hide the full list';
      }
    });
  });

  /* ---------------------------------------------------------------- show more */

  doc.querySelectorAll('[data-more]').forEach(function (button) {
    button.addEventListener('click', function () {
      var section = button.closest('section');
      if (!section) return;
      var hidden = Array.prototype.slice.call(section.querySelectorAll('.extra-card.is-hidden'));
      hidden.slice(0, 10).forEach(function (card) {
        card.classList.remove('is-hidden');
      });
      if (hidden.length <= 10) button.classList.add('is-hidden');
    });
  });

  /* ---------------------------------------------------------------- home chips */

  var homeChips = doc.querySelectorAll('[data-home-chip]');
  if (homeChips.length) {
    var homeFilters = { open: false, free: false, topRated: false, verified: false };
    var applyHomeFilters = function () {
      doc.querySelectorAll('.shop-card').forEach(function (card) {
        var show =
          (!homeFilters.open || card.getAttribute('data-open') === 'true') &&
          (!homeFilters.free || card.getAttribute('data-free') === 'true') &&
          (!homeFilters.topRated || Number(card.getAttribute('data-rating') || 0) > 0) &&
          (!homeFilters.verified || card.getAttribute('data-verified') === 'true');
        card.classList.toggle('is-filtered', !show);
      });
    };
    homeChips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var key = chip.getAttribute('data-home-chip');
        homeFilters[key] = !homeFilters[key];
        chip.classList.toggle('is-selected', homeFilters[key]);
        chip.setAttribute('aria-pressed', homeFilters[key] ? 'true' : 'false');
        applyHomeFilters();
      });
    });
  }

  /* ---------------------------------------------------------------- category */

  var shopList = doc.querySelector('[data-shop-list]');

  if (shopList) {
    var rows = Array.prototype.slice.call(shopList.querySelectorAll('.shop-row'));
    rows.forEach(function (row, index) {
      row.setAttribute('data-order', String(index));
    });

    var baseShown = rows.filter(function (row) {
      return !row.classList.contains('is-extra');
    }).length || 6;
    var shown = baseShown;
    var sortMode = 'nearest';
    var sortLabels = {
      nearest: 'Nearest',
      open: 'Open now',
      items: 'Most items',
      rated: 'Top rated',
      newest: 'Newest',
      name: 'Name A to Z'
    };
    var activeFilters = { open: false, verified: false, free: false, cart: false };

    var emptyState = doc.createElement('div');
    emptyState.className = 'filter-empty is-hidden';
    emptyState.innerHTML =
      '<h2>No shops match your filters</h2>' +
      '<p>Your filters hid everything in this category.</p>' +
      '<button type="button" class="btn-secondary" data-clear-filters>Clear filters</button>';
    shopList.parentNode.insertBefore(emptyState, shopList.nextSibling);

    var numeric = function (row, key) {
      return Number(row.getAttribute('data-' + key) || 0);
    };

    var sortRows = function () {
      var sorted = rows.slice();
      sorted.sort(function (a, b) {
        if (sortMode === 'open') {
          var openDiff = numeric(b, 'open') - numeric(a, 'open');
          if (openDiff) return openDiff;
        }
        if (sortMode === 'rated' || sortMode === 'items') {
          var ratingDiff = numeric(b, 'rating') - numeric(a, 'rating');
          if (ratingDiff) return ratingDiff;
        }
        if (sortMode === 'name') {
          return String(a.getAttribute('data-name') || '').localeCompare(
            String(b.getAttribute('data-name') || ''),
            'en'
          );
        }
        return numeric(a, 'order') - numeric(b, 'order');
      });
      sorted.forEach(function (row) {
        shopList.appendChild(row);
      });
    };

    var matches = function (row) {
      if (activeFilters.open && row.getAttribute('data-open') !== 'true') return false;
      if (activeFilters.verified && row.getAttribute('data-verified') !== 'true') return false;
      if (activeFilters.free && row.getAttribute('data-free') !== 'true') return false;
      if (activeFilters.cart && row.getAttribute('data-cart') !== 'true') return false;
      return true;
    };

    var moreButton = doc.querySelector('[data-category-more]');

    var applyCategory = function () {
      var filtered = rows.filter(matches);
      filtered.forEach(function (row, index) {
        row.classList.toggle('is-hidden', index >= shown);
      });
      rows.forEach(function (row) {
        if (filtered.indexOf(row) === -1) row.classList.add('is-hidden');
      });
      emptyState.classList.toggle('is-hidden', filtered.length > 0);
      shopList.classList.toggle('is-hidden', filtered.length === 0);
      if (moreButton) {
        moreButton.classList.toggle('is-hidden', filtered.length <= shown);
        if (moreButton.parentNode) moreButton.parentNode.classList.toggle('is-hidden', filtered.length <= shown);
      }
    };

    doc.querySelectorAll('[data-filter]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var key = chip.getAttribute('data-filter');
        if (!(key in activeFilters)) return;
        activeFilters[key] = !activeFilters[key];
        chip.setAttribute('aria-pressed', activeFilters[key] ? 'true' : 'false');
        shown = baseShown;
        applyCategory();
      });
    });

    var clearFilters = emptyState.querySelector('[data-clear-filters]');
    if (clearFilters) {
      clearFilters.addEventListener('click', function () {
        Object.keys(activeFilters).forEach(function (key) {
          activeFilters[key] = false;
        });
        doc.querySelectorAll('[data-filter]').forEach(function (chip) {
          chip.setAttribute('aria-pressed', 'false');
        });
        shown = baseShown;
        applyCategory();
      });
    }

    if (moreButton) {
      moreButton.addEventListener('click', function () {
        shown += 10;
        applyCategory();
      });
    }

    var sortButton = doc.querySelector('[data-sort-button]');
    if (sortButton) {
      sortButton.addEventListener('click', function () {
        openSortSheet(sortMode, function (value) {
          sortMode = value;
          sortButton.textContent = sortLabels[value] || 'Nearest';
          if (value !== 'name') {
            sortButton.innerHTML =
              '<svg class="icon-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4v16M4 8l4-4 4 4"></path><path d="M16 20V4M12 16l4 4 4-4"></path></svg>' +
              '<span>' + (sortLabels[value] || 'Nearest') + '</span>';
          } else {
            sortButton.textContent = sortLabels[value];
          }
          sortRows();
          applyCategory();
        });
      });
    }

    applyCategory();
  }

  function openSortSheet(current, choose) {
    var options = [
      ['nearest', 'Nearest first', 'Storefronts first, then your island, then who delivers here'],
      ['open', 'Open right now', 'Closed shops drop to the bottom'],
      ['items', 'Most items', 'Bigger catalogues first'],
      ['rated', 'Top rated', 'Only some shops carry a rating so far'],
      ['newest', 'Newest on Ganelaamu', ''],
      ['name', 'Name A to Z', '']
    ];
    var selected = current;
    var backdrop = doc.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML =
      '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sort-sheet-title">' +
      '<div class="sheet-head"><h2 id="sort-sheet-title">Sort shops</h2>' +
      '<button type="button" class="sheet-close" data-sheet-close aria-label="Close">×</button></div>' +
      '<div class="sheet-body">' +
      options
        .map(function (option) {
          return (
            '<button type="button" class="sheet-option" data-sheet-option="' + option[0] + '">' +
            '<span><span class="sheet-option-title">' + option[1] + '</span>' +
            (option[2] ? '<span class="sheet-option-sub">' + option[2] + '</span>' : '') +
            '</span><span class="sheet-radio" aria-hidden="true"></span></button>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="sheet-foot"><button type="button" class="btn-primary btn-full" data-sheet-done>Show shops</button></div>' +
      '</div>';

    doc.body.appendChild(backdrop);
    doc.body.classList.add('sheet-open');

    var sync = function () {
      backdrop.querySelectorAll('[data-sheet-option]').forEach(function (button) {
        var on = button.getAttribute('data-sheet-option') === selected;
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    };
    sync();

    var close = function () {
      backdrop.remove();
      doc.body.classList.remove('sheet-open');
    };

    backdrop.addEventListener('click', function (event) {
      if (event.target === backdrop) close();
    });
    backdrop.querySelector('[data-sheet-close]').addEventListener('click', close);
    backdrop.querySelector('[data-sheet-done]').addEventListener('click', function () {
      close();
      choose(selected);
    });
    backdrop.querySelectorAll('[data-sheet-option]').forEach(function (button) {
      button.addEventListener('click', function () {
        selected = button.getAttribute('data-sheet-option');
        sync();
      });
    });
    doc.addEventListener('keydown', function onKey(event) {
      if (event.key === 'Escape') {
        close();
        doc.removeEventListener('keydown', onKey);
      }
    });
  }

  /* ---------------------------------------------------------------- search */

  var overlay = doc.querySelector('[data-search-overlay]');
  if (overlay) {
    var input = overlay.querySelector('[data-search-input]');
    var note = overlay.querySelector('[data-search-note]');
    var clear = overlay.querySelector('[data-search-clear]');
    var lastFocus = null;

    var openSearch = function (event) {
      if (event) event.preventDefault();
      lastFocus = doc.activeElement;
      overlay.classList.remove('is-hidden');
      doc.body.style.overflow = 'hidden';
      window.setTimeout(function () {
        if (input) input.focus();
      }, 30);
    };

    var closeSearch = function () {
      overlay.classList.add('is-hidden');
      doc.body.style.overflow = '';
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };

    doc.querySelectorAll('[data-search]').forEach(function (button) {
      button.addEventListener('click', openSearch);
    });
    overlay.querySelector('[data-search-close]').addEventListener('click', closeSearch);
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeSearch();
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !overlay.classList.contains('is-hidden')) closeSearch();
    });

    if (clear) {
      clear.addEventListener('click', function () {
        if (input) {
          input.value = '';
          input.focus();
        }
        if (note) note.textContent = 'Search across every shop in the Maldives.';
      });
    }

    if (input) {
      input.addEventListener('input', function () {
        if (!note) return;
        var value = input.value.trim();
        note.textContent = value
          ? 'Showing matches for “' + value + '” across the Maldives.'
          : 'Search across every shop in the Maldives.';
      });
    }

    overlay.querySelectorAll('.search-tags .chip').forEach(function (tag) {
      tag.addEventListener('click', function () {
        if (!input) return;
        input.value = tag.textContent.trim();
        input.focus();
        if (note) note.textContent = 'Showing matches for “' + input.value + '” across the Maldives.';
      });
    });
  }

  /* ---------------------------------------------------------------- password */

  doc.querySelectorAll('[data-password-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var field = button.closest('.password-wrap');
      var input = field ? field.querySelector('input') : null;
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', show ? 'true' : 'false');
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  });

  /* ---------------------------------------------------------------- login mock buttons */

  var toast = doc.querySelector('[data-login-toast]');
  var toastTimer = null;
  var showToast = function () {
    if (!toast) return;
    toast.classList.remove('is-hidden');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.add('is-hidden');
    }, 2600);
  };

  doc.querySelectorAll('[data-forgot], .btn-google').forEach(function (button) {
    button.addEventListener('click', showToast);
  });

  /* ---------------------------------------------------------------- back */

  doc.querySelectorAll('[data-back]').forEach(function (button) {
    button.addEventListener('click', function () {
      if (window.history.length > 1) window.history.back();
      else window.location.assign('/');
    });
  });

  /* ---------------------------------------------------------------- islands */

  var islandData = doc.querySelector('[data-island-data]');
  if (islandData) {
    var islands = [];
    try {
      islands = JSON.parse(islandData.textContent || '[]');
    } catch (error) {
      islands = [];
    }

    doc.querySelectorAll('[data-island]').forEach(function (button) {
      button.addEventListener('click', function () {
        openIslandSheet(islands);
      });
    });
  }

  function openIslandSheet(islands) {
    var backdrop = doc.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML =
      '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="island-sheet-title">' +
      '<div class="sheet-head"><h2 id="island-sheet-title">Where are you?</h2>' +
      '<button type="button" class="sheet-close" data-sheet-close aria-label="Close">×</button></div>' +
      '<p class="sheet-note">Choose an island in Laamu Atoll.</p>' +
      '<div class="sheet-body island-list">' +
      '<button type="button" class="island-option" data-island-option="">All Laamu Atoll</button>' +
      islands
        .map(function (island) {
          return (
            '<button type="button" class="island-option" data-island-option="' +
            escapeAttr(island) +
            '">' +
            escapeHtml(island) +
            '</button>'
          );
        })
        .join('') +
      '</div></div>';
    doc.body.appendChild(backdrop);
    doc.body.classList.add('sheet-open');

    var close = function () {
      backdrop.remove();
      doc.body.classList.remove('sheet-open');
    };
    backdrop.addEventListener('click', function (event) {
      if (event.target === backdrop) close();
    });
    backdrop.querySelector('[data-sheet-close]').addEventListener('click', close);
    backdrop.querySelectorAll('[data-island-option]').forEach(function (option) {
      option.addEventListener('click', function () {
        var name = option.getAttribute('data-island-option') || 'Laamu Atoll';
        doc.querySelectorAll('[data-island-name]').forEach(function (label) {
          label.textContent = name;
        });
        close();
      });
    });
    doc.addEventListener('keydown', function onKey(event) {
      if (event.key === 'Escape') {
        close();
        doc.removeEventListener('keydown', onKey);
      }
    });
  }

  /* ---------------------------------------------------------------- social app */

  var feedList = doc.getElementById('social-feed-list');
  var feedSeedEl = doc.getElementById('ganelaamu-feed-seed');
  var storeProfilesEl = doc.getElementById('ganelaamu-store-profiles');

  if (feedList && feedSeedEl) {
    var POSTS_STORAGE_KEY = 'ganelaamu-social-posts-v1';
    var PROFILE_STORAGE_KEY = 'ganelaamu-seller-defaults-v1';
    var INTERACTIONS_KEY = 'ganelaamu-interactions-v1';
    var INQUIRIES_KEY = 'ganelaamu-inquiries-v1';
    var NOTIFICATIONS_KEY = 'ganelaamu-notifications-v1';
    var CART_KEY = 'ganelaamu-cart-v1';
    var supaClient = window.supabase && window.supabase.createClient('https://okapvupozbtrbaeqgqof.supabase.co', 'sb_publishable_AfCsX6IpwqtC52V1rIvbrg_2sE8Ui__');
    var activeTab = 'home';
    var activeFeedCat = 'all';
    var feedFilterGroups = {
      'locals': ['other', 'homefood'],
      'rentals': ['other'],
      'food-order': ['homefood', 'rest'],
      'services': ['salon', 'other', 'auto'],
      'shops': null
    };
    var uploadedImageDataUrl = '';

    function loadStoreMap(key, fallback) {
      try {
        var value = JSON.parse(localStorage.getItem(key));
        return value && typeof value === 'object' ? value : fallback;
      } catch (error) {
        return fallback;
      }
    }
    function saveStoreMap(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        /* storage may be full */
      }
    }
    function loadCart() {
      return loadStoreMap(CART_KEY, []);
    }
    function saveCart(cart) {
      saveStoreMap(CART_KEY, cart);
    }
    function addToCart(post) {
      if (!post) return;
      var cart = loadCart();
      var existing = cart.find(function (item) { return item.postId === post.id; });
      if (existing) existing.qty += 1;
      else cart.push({
        postId: post.id,
        storeSlug: post.storeSlug,
        storeName: post.storeName,
        item: post.itemName || post.caption || 'Item',
        price: Number(post.price) || 0,
        qty: 1
      });
      saveCart(cart);
      showSocialToast('Added to cart.', false);
      closeModal('post-detail-modal');
      renderInbox();
    }
    function countWords(text) {
      return String(text || '').trim().split(/\s+/).filter(Boolean).length;
    }
    function findPost(id) {
      var list = loadUserPosts();
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      for (var j = 0; j < seedPosts.length; j++) if (seedPosts[j].id === id) return seedPosts[j];
      return null;
    }
    function updateCommentCount() {
      var input = doc.getElementById('comment-text');
      var counter = doc.getElementById('comment-word-count');
      if (!input || !counter) return;
      var count = countWords(input.value);
      counter.textContent = count + ' / 15 words';
      counter.classList.toggle('is-error', count > 15);
    }
    function submitComment() {
      if (!commentPostId) return;
      var input = doc.getElementById('comment-text');
      var text = input ? input.value.trim() : '';
      var count = countWords(text);
      if (!count || count > 15) {
        showSocialToast('Comments must be 1–15 words.', true);
        return;
      }
      if (!interactions[commentPostId]) interactions[commentPostId] = {};
      if (!interactions[commentPostId].comments) interactions[commentPostId].comments = [];
      interactions[commentPostId].comments.push({ text: text, author: 'You', createdAt: Date.now() });
      saveStoreMap(INTERACTIONS_KEY, interactions);
      closeModal('comment-modal');
      renderFeed();
      showSocialToast('Comment added.', false);
      notify('New comment', text);
    }
    function repostPost(id) {
      if (!isPremiumUser) {
        showSocialToast('Reposting is for premium shops.', true);
        return;
      }
      if (!canPublish()) return;
      var original = findPost(id);
      if (!original) return;
      var now = Date.now();
      var copy = Object.assign({}, original, {
        id: 'post-' + now,
        createdAt: now,
        expiresAt: original.expiresAt ? now + (original.expiresAt - original.createdAt) : null,
        isRepost: true,
        repostOf: id,
        likes: 0,
        shares: 0
      });
      var list = loadUserPosts();
      list.unshift(copy);
      saveUserPosts(list);
      if (!interactions[id]) interactions[id] = {};
      interactions[id].reposted = true;
      saveStoreMap(INTERACTIONS_KEY, interactions);
      renderFeed();
      showSocialToast('Reposted — your item is back at the top.', false);
      notify('Repost published', original.itemName || original.caption || 'Your post');
    }
    function createInquiry(post) {
      if (!post) return;
      var inquiries = loadStoreMap(INQUIRIES_KEY, []);
      var inquiry = {
        id: 'inq-' + Date.now(),
        postId: post.id,
        item: post.itemName || post.caption || 'Item',
        sellerSlug: post.storeSlug,
        sellerName: post.storeName,
        buyerName: 'You',
        message: 'I would like to buy this item.',
        type: 'buy_request',
        status: 'pending',
        amount: Number(post.price) || 0,
        delivery: false,
        createdAt: Date.now()
      };
      inquiries.unshift(inquiry);
      saveStoreMap(INQUIRIES_KEY, inquiries);
      if (supaClient && autoStore) {
        supaClient.from('inquiries').insert({
          post_id: post.id,
          seller_id: autoStore.user_id || autoStore.id || null,
          buyer_id: null,
          buyer_name: 'You',
          message: inquiry.message,
          type: 'buy_request',
          status: 'pending',
          amount: inquiry.amount
        }).then(function () {});
      }
      notify('Buy request sent', 'Waiting for ' + (post.storeName || 'the seller') + ' to accept.');
      showSocialToast('Buy request sent to the seller.', false);
      closeModal('post-detail-modal');
      renderInbox();
    }
    function renderInbox() {
      var listEl = doc.getElementById('inbox-list');
      if (!listEl) return;
      var cart = loadCart();
      var groups = {};
      cart.forEach(function (item) {
        var key = item.storeSlug || item.storeName || 'shop';
        if (!groups[key]) groups[key] = { name: item.storeName || 'Shop', items: [], total: 0 };
        groups[key].items.push(item);
        groups[key].total += (Number(item.price) || 0) * (Number(item.qty) || 1);
      });
      var cartHtml = Object.keys(groups).length
        ? '<section class="inbox-section"><h3>Your cart</h3>' + Object.keys(groups).map(function (key) {
            var group = groups[key];
            return '<article class="inquiry-card">' +
              '<h3>' + escapeHtml(group.name) + '</h3>' +
              '<p>' + group.items.map(function (item) { return escapeHtml(item.item) + ' × ' + item.qty; }).join(', ') + '</p>' +
              '<p>Shop total: MVR ' + escapeHtml(group.total) + '</p>' +
              '<button type="button" class="btn-primary btn-full" data-send-cart="' + escapeAttr(key) + '">Send buy request to this shop</button>' +
              '</article>';
          }).join('') + '</section>'
        : '';

      var inquiries = loadStoreMap(INQUIRIES_KEY, []);
      var inquiryHtml = inquiries.length
        ? inquiries.map(function (inquiry) {
            var status = inquiry.status === 'paid' ? 'Sale complete' : inquiry.status === 'accepted' ? 'Accepted' : inquiry.status === 'declined' ? 'Declined — out of stock' : 'Pending';
            var details = inquiry.items
              ? inquiry.items.map(function (item) { return escapeHtml(item.item) + ' × ' + item.qty; }).join(', ')
              : escapeHtml(inquiry.item || 'Item');
            return '<article class="inquiry-card">' +
              '<h3>' + escapeHtml(inquiry.sellerName || 'Shop') + '</h3>' +
              '<p>' + details + '</p>' +
              '<p>Status: ' + status + ' · Item total: MVR ' + escapeHtml(inquiry.amount || 0) + '</p>' +
              (inquiry.status === 'pending'
                ? '<button type="button" class="btn-primary btn-full" data-accept-inquiry="' + escapeAttr(inquiry.id) + '">Accept request</button>' +
                  '<button type="button" class="btn-secondary btn-full" data-decline-inquiry="' + escapeAttr(inquiry.id) + '">Decline — out of stock</button>'
                : inquiry.status === 'accepted'
                  ? '<button type="button" class="btn-secondary btn-full" data-pay-inquiry="' + escapeAttr(inquiry.id) + '">Pay &amp; upload slip</button>'
                  : inquiry.status === 'paid'
                    ? '<p class="field-hint">Account: ACCOUNT NUMBER PLACEHOLDER · Slip: ' + escapeHtml(inquiry.slipName || 'uploaded') + '</p>' +
                      (inquiry.delivery ? '<p class="field-hint">Delivery fee pending: MVR 5</p>' : '')
                    : '') +
              '</article>';
          }).join('')
        : '<p class="inbox-note">No inquiries yet.</p>';

      var notes = loadStoreMap(NOTIFICATIONS_KEY, []).slice(0, 3);
      var notesHtml = notes.length
        ? '<section class="inbox-section"><h3>Notifications</h3>' + notes.map(function (note) {
            return '<p class="field-hint">' + escapeHtml(note.title) + ' — ' + escapeHtml(note.body) + '</p>';
          }).join('') + '</section>'
        : '';

      listEl.innerHTML = cartHtml + '<section class="inbox-section"><h3>Inquiries</h3>' + inquiryHtml + '</section>' + notesHtml;
    }
    function sendCartInquiry(slug) {
      var cart = loadCart();
      var items = cart.filter(function (item) { return (item.storeSlug || item.storeName || 'shop') === slug; });
      if (!items.length) return;
      var total = items.reduce(function (sum, item) { return sum + (Number(item.price) || 0) * (Number(item.qty) || 1); }, 0);
      var inquiries = loadStoreMap(INQUIRIES_KEY, []);
      var inquiry = {
        id: 'inq-' + Date.now(),
        postId: items[0].postId,
        items: items,
        item: items.map(function (item) { return item.item; }).join(', '),
        sellerSlug: slug,
        sellerName: items[0].storeName || 'Shop',
        buyerName: 'You',
        message: 'Buy request for ' + items.length + ' item(s).',
        type: 'buy_request',
        status: 'pending',
        amount: total,
        delivery: false,
        createdAt: Date.now()
      };
      inquiries.unshift(inquiry);
      saveStoreMap(INQUIRIES_KEY, inquiries);
      saveCart(cart.filter(function (item) { return (item.storeSlug || item.storeName || 'shop') !== slug; }));
      notify('Buy request sent', inquiry.sellerName + ' · MVR ' + total);
      showSocialToast('Buy request sent to ' + inquiry.sellerName + '.', false);
      renderInbox();
    }
    function declineInquiry(id) {
      var inquiries = loadStoreMap(INQUIRIES_KEY, []);
      var inquiry = inquiries.find(function (item) { return item.id === id; });
      if (!inquiry) return;
      inquiry.status = 'declined';
      inquiry.declineMessage = 'Out of stock';
      inquiry.declinedAt = Date.now();
      saveStoreMap(INQUIRIES_KEY, inquiries);
      notify('Request declined', inquiry.item + ' — out of stock');
      renderInbox();
      showSocialToast('Buyer notified: out of stock.', false);
    }
    function acceptInquiry(id) {
      var inquiries = loadStoreMap(INQUIRIES_KEY, []);
      var inquiry = inquiries.find(function (item) { return item.id === id; });
      if (!inquiry) return;
      inquiry.status = 'accepted';
      inquiry.acceptedAt = Date.now();
      saveStoreMap(INQUIRIES_KEY, inquiries);
      notify('Request accepted', inquiry.item + ' · MVR ' + inquiry.amount);
      renderInbox();
      showSocialToast('Request accepted. Buyer can pay now.', false);
    }
    function openPaymentWall(id) {
      activeInquiryId = id;
      var inquiries = loadStoreMap(INQUIRIES_KEY, []);
      var inquiry = inquiries.find(function (item) { return item.id === id; });
      if (!inquiry) return;
      var summary = doc.getElementById('payment-summary');
      if (summary) summary.textContent = inquiry.item + ' · MVR ' + inquiry.amount;
      var delivery = doc.getElementById('payment-delivery');
      if (delivery) delivery.checked = Boolean(inquiry.delivery);
      openModal('payment-wall-modal');
    }
    function submitPayment() {
      if (!activeInquiryId) return;
      var inquiries = loadStoreMap(INQUIRIES_KEY, []);
      var inquiry = inquiries.find(function (item) { return item.id === activeInquiryId; });
      if (!inquiry) return;
      var delivery = doc.getElementById('payment-delivery');
      var slip = doc.getElementById('payment-slip');
      if (!slip || !slip.files || !slip.files[0]) {
        var status = doc.getElementById('payment-status');
        if (status) status.textContent = 'Upload the payment slip first.';
        return;
      }
      inquiry.delivery = Boolean(delivery && delivery.checked);
      inquiry.amount = (Number(inquiry.amount) || 0) + (inquiry.delivery ? 5 : 0);
      inquiry.status = 'paid';
      inquiry.paidAt = Date.now();
      inquiry.slipName = slip.files[0].name;
      inquiry.sellerStatus = 'sale_complete';
      inquiry.deliveryPaid = false;
      saveStoreMap(INQUIRIES_KEY, inquiries);
      notify('Sale complete', inquiry.item + ' · MVR ' + inquiry.amount);
      if (inquiry.delivery) notify('Delivery fee pending', 'MVR 5 awaiting admin billing.');
      closeModal('payment-wall-modal');
      renderInbox();
      showSocialToast('Payment slip uploaded.', false);
    }

    function isOwnPost(post) {
      if (!post || !autoStore) return false;
      return post.storeSlug === autoStore.slug || post.store_slug === autoStore.slug ||
        post.user_id === autoStore.user_id || post.storeName === autoStore.name;
    }
    function notify(title, body) {
      var list = loadStoreMap(NOTIFICATIONS_KEY, []);
      list.unshift({ id: 'note-' + Date.now(), title: title, body: body, read: false, createdAt: Date.now() });
      saveStoreMap(NOTIFICATIONS_KEY, list.slice(0, 50));
    }
    function canPublish() {
      if (isPremiumUser) return true;
      var now = Date.now();
      var dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      var monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      var posts = loadUserPosts().filter(function (post) { return !post.isRepost; });
      var daily = posts.filter(function (post) { return post.createdAt >= dayStart.getTime(); });
      var monthly = posts.filter(function (post) { return post.createdAt >= monthStart.getTime(); });
      if (daily.length >= 5) {
        showSocialToast('Daily limit reached: 5 posts per day for free shops.', true);
        return false;
      }
      if (monthly.length >= 15) {
        showSocialToast('Monthly limit reached: 15 posts. Delete a post to add another.', true);
        return false;
      }
      return true;
    }

    var interactions = loadStoreMap(INTERACTIONS_KEY, {});
    var commentPostId = null;
    var activeInquiryId = null;
    var storeProfiles = {};
    try {
      storeProfiles = JSON.parse(storeProfilesEl ? storeProfilesEl.textContent : '{}');
    } catch (e) {
      storeProfiles = {};
    }

    var seedPostsRaw = [];
    try {
      seedPostsRaw = JSON.parse(feedSeedEl.textContent || '[]');
    } catch (e) {
      seedPostsRaw = [];
    }

    var nowMs = Date.now();
    var seedPosts = seedPostsRaw.map(function (p) {
      var created = nowMs - (p.ageMinutes || 15) * 60000;
      return Object.assign({}, p, {
        createdAt: created,
        expiresAt: created + (p.durationHours || 48) * 3600000
      });
    });

    function loadUserPosts() {
      try {
        var raw = localStorage.getItem(POSTS_STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    }

    function saveUserPosts(list) {
      try {
        localStorage.setItem(POSTS_STORAGE_KEY, JSON.stringify(list));
      } catch (e) {
        showSocialToast('Could not save post locally (storage full).', true);
      }
    }

    function getActivePosts() {
      var currentNow = Date.now();
      var combined = loadUserPosts().concat(seedPosts);
      return combined
        .filter(function (p) { return !p.expiresAt || p.expiresAt > currentNow; })
        .sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    }

    function showSocialToast(msg, isError) {
      var toastEl = doc.getElementById('social-toast');
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.style.background = isError ? '#dc2626' : '#12a150';
      toastEl.classList.remove('is-hidden');
      window.setTimeout(function () { toastEl.classList.add('is-hidden'); }, 3000);
    }

    function formatRelativeTime(ts) {
      var diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
      if (diffSec < 60) return 'Just now';
      var diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return diffMin + 'm ago';
      var diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return diffHr + 'h ago';
      return Math.floor(diffHr / 24) + 'd ago';
    }

    function formatTimeLeft(expiresAt) {
      if (!expiresAt) return { text: 'Always on', urgent: false };
      var leftMs = expiresAt - Date.now();
      if (leftMs <= 0) return { text: 'Expired', urgent: true };
      var leftMin = Math.ceil(leftMs / 60000);
      if (leftMin < 60) return { text: leftMin + 'm left', urgent: true };
      var leftHr = Math.floor(leftMin / 60);
      if (leftHr < 24) return { text: leftHr + 'h left', urgent: leftHr <= 3 };
      var leftDays = Math.floor(leftHr / 24);
      var remHr = leftHr % 24;
      return { text: leftDays + 'd' + (remHr ? ' ' + remHr + 'h' : '') + ' left', urgent: false };
    }

    function avatarHtml(name, logoUrl, cls) {
      if (logoUrl) {
        return '<img class="' + cls + '" src="' + escapeAttr(logoUrl) + '" alt="" loading="lazy">';
      }
      var initials = String(name || '?').trim().slice(0, 2).toUpperCase();
      return '<span class="' + cls + ' avatar-fallback">' + escapeHtml(initials) + '</span>';
    }

    function renderFeed() {
      var posts = getActivePosts();
      if (activeFeedCat !== 'all') {
        var group = feedFilterGroups[activeFeedCat];
        if (group === null) {
          // "Shops" shows every post.
        } else if (group) {
          posts = posts.filter(function (p) { return group.indexOf(p.categorySlug) !== -1; });
        } else {
          posts = posts.filter(function (p) { return p.categorySlug === activeFeedCat; });
        }
      }
      if (!posts.length) {
        feedList.innerHTML =
          '<div class="feed-empty">' +
          '<h3>No active posts in this category</h3>' +
          '<p>Be the first to post an item for sale here!</p>' +
          '</div>';
        return;
      }

      feedList.innerHTML = posts.map(function (post) {
        var left = formatTimeLeft(post.expiresAt);
        var priceHtml = Number(post.price) > 0
          ? '<span class="post-price-tag">MVR ' + escapeHtml(post.price) + '</span>'
          : '';
        var verifiedBadge = post.verified ? '<span class="post-verified" title="Verified seller">✓</span>' : '';
        var imgHtml = post.image
          ? '<div class="post-media" data-view-post="' + escapeAttr(post.id) + '">' +
              '<img src="' + escapeAttr(post.image) + '" alt="' + escapeAttr(post.itemName || post.caption) + '" loading="lazy">' +
              priceHtml +
            '</div>'
          : (priceHtml ? '<div class="post-price-inline">' + priceHtml + '</div>' : '');

        return (
          '<article class="feed-card" data-post-id="' + escapeAttr(post.id) + '">' +
            '<div class="post-card-head">' +
              '<button type="button" class="post-author-btn" data-open-store="' + escapeAttr(post.storeSlug) + '" data-store-name="' + escapeAttr(post.storeName) + '">' +
                avatarHtml(post.storeName, post.storeLogo, 'post-avatar') +
                '<span class="post-author-meta">' +
                  '<span class="post-author-name">' + escapeHtml(post.storeName) + verifiedBadge + '</span>' +
                  '<span class="post-author-sub">' + escapeHtml(post.island || 'Malé') + ' · ' + formatRelativeTime(post.createdAt) + '</span>' +
                '</span>' +
              '</button>' +
              '<span class="post-timebound-pill' + (left.urgent ? ' is-urgent' : '') + '">⏱ ' + escapeHtml(left.text) + '</span>' +
            '</div>' +
            imgHtml +
            '<div class="post-card-body" data-view-post="' + escapeAttr(post.id) + '">' +
              (post.itemName ? '<h3 class="post-item-title">' + escapeHtml(post.itemName) + '</h3>' : '') +
              '<p class="post-caption">' + escapeHtml(post.caption) + '</p>' +
            '</div>' +
            '<div class="post-actions">' +
              '<button type="button" class="post-action' + (interactions[post.id] && interactions[post.id].liked ? ' is-active' : '') + '" data-like="' + escapeAttr(post.id) + '">♥ <span>' + ((Number(post.likes) || 0) + (interactions[post.id] && interactions[post.id].liked ? 1 : 0)) + '</span></button>' +
              '<button type="button" class="post-action" data-comment="' + escapeAttr(post.id) + '">💬 <span>' + ((interactions[post.id] && interactions[post.id].comments ? interactions[post.id].comments.length : 0) + (Number(post.comments) || 0)) + '</span></button>' +
              '<button type="button" class="post-action" data-share="' + escapeAttr(post.id) + '">↗ <span>' + (Number(post.shares) || 0) + '</span></button>' +
              (isPremiumUser && isOwnPost(post) ? '<button type="button" class="post-action" data-repost="' + escapeAttr(post.id) + '">⟳ Repost</button>' : '') +
            '</div>' +
            '<div class="post-card-foot">' +
              '<div class="post-foot-tags">' +
                '<button type="button" class="post-cat-pill" data-filter-cat="' + escapeAttr(post.categorySlug) + '">#' + escapeHtml(post.categoryTitle || post.categorySlug) + '</button>' +
                (post.availability ? '<span class="post-avail-pill' + (post.availability === 'Ready In Stock' ? ' is-ready' : '') + '">' + escapeHtml(post.availability) + '</span>' : '') +
              '</div>' +
              '<button type="button" class="post-buy-btn" data-buy="' + escapeAttr(post.id) + '">Tap to buy →</button>' +
            '</div>' +
          '</article>'
        );
      }).join('');
    }

    function renderStoresDirectory() {
      var container = doc.getElementById('stores-dynamic-directory');
      if (!container) return;
      var activePosts = getActivePosts();
      var bySlug = {};
      activePosts.forEach(function (p) {
        var key = p.storeSlug || p.storeName;
        if (!bySlug[key]) {
          bySlug[key] = {
            slug: p.storeSlug,
            name: p.storeName,
            logo: p.storeLogo,
            island: p.island || 'Malé',
            categoryTitle: p.categoryTitle || '',
            count: 0
          };
        }
        bySlug[key].count += 1;
      });
      var storesList = Object.keys(bySlug).map(function (k) { return bySlug[k]; });
      if (!storesList.length) {
        container.innerHTML =
          '<div class="feed-empty">' +
          '<h3>No stores yet</h3>' +
          '<p>Post an item for sale and your store profile will appear here.</p>' +
          '</div>';
        return;
      }
      container.innerHTML =
        '<section class="home-section"><h2 class="section-title">Active Stores (' + storesList.length + ')</h2>' +
        '<div class="shop-grid">' +
        storesList.map(function (s) {
          return (
            '<button type="button" class="shop-card" style="text-align:left;cursor:pointer;" data-open-store="' + escapeAttr(s.slug) + '" data-store-name="' + escapeAttr(s.name) + '">' +
              '<div class="card-head">' +
                avatarHtml(s.name, s.logo, 'card-logo') +
                '<div class="card-copy">' +
                  '<div class="card-title">' + escapeHtml(s.name) + '</div>' +
                  '<div class="card-meta">' + escapeHtml(s.island) + ' · ' + s.count + ' active post' + (s.count === 1 ? '' : 's') + '</div>' +
                '</div>' +
              '</div>' +
            '</button>'
          );
        }).join('') +
        '</div></section>';
    }

    // Tab Switching (Feed vs Stores)
    function switchAppTab(tabName) {
      activeTab = tabName;
      doc.querySelectorAll('[data-app-tab]').forEach(function (btn) {
        var on = btn.getAttribute('data-app-tab') === tabName;
        btn.classList.toggle('is-active', on);
        if (btn.hasAttribute('aria-selected')) btn.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      });
      doc.querySelectorAll('[data-tab-panel]').forEach(function (panel) {
        panel.classList.toggle('is-hidden', panel.getAttribute('data-tab-panel') !== tabName);
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    doc.addEventListener('click', function (event) {
      var tabBtn = event.target.closest('[data-app-tab]');
      if (tabBtn) {
        switchAppTab(tabBtn.getAttribute('data-app-tab'));
        return;
      }

      var openComposerBtn = event.target.closest('[data-open-composer]');
      if (openComposerBtn) {
        try {
          autoStore = JSON.parse(localStorage.getItem('ganelaamu-shop-profile-v1') || 'null');
        } catch (e) {
          autoStore = null;
        }
        if (autoStore) {
          if (autoStore.name || autoStore.shop_name) doc.getElementById('post-store-name').value = autoStore.name || autoStore.shop_name;
          if (autoStore.island) doc.getElementById('post-island').value = autoStore.island;
          var shopContact = autoStore.whatsapp_number || autoStore.phone || autoStore.contact;
          if (shopContact) doc.getElementById('post-whatsapp').value = shopContact;
        }
        openModal('post-composer-modal');
        return;
      }

      var closeModalBtn = event.target.closest('[data-close-modal]');
      if (closeModalBtn) {
        closeModal(closeModalBtn.getAttribute('data-close-modal'));
        return;
      }

      var likeBtn = event.target.closest('[data-like]');
      if (likeBtn) {
        var id = likeBtn.getAttribute('data-like');
        if (!interactions[id]) interactions[id] = {};
        interactions[id].liked = !interactions[id].liked;
        saveStoreMap(INTERACTIONS_KEY, interactions);
        renderFeed();
        return;
      }
      var commentBtn = event.target.closest('[data-comment]');
      if (commentBtn) {
        commentPostId = commentBtn.getAttribute('data-comment');
        var commentText = doc.getElementById('comment-text');
        if (commentText) commentText.value = '';
        updateCommentCount();
        openModal('comment-modal');
        return;
      }
      var shareBtn = event.target.closest('[data-share]');
      if (shareBtn) {
        var shareId = shareBtn.getAttribute('data-share');
        var post = findPost(shareId);
        var shareText = post ? (post.itemName || post.caption || 'Ganelaamu post') : 'Ganelaamu';
        if (navigator.share) {
          navigator.share({ title: 'Ganelaamu', text: shareText, url: location.href }).catch(function () {});
        } else if (navigator.clipboard) {
          navigator.clipboard.writeText(location.href).catch(function () {});
        }
        if (!interactions[shareId]) interactions[shareId] = {};
        interactions[shareId].shares = (interactions[shareId].shares || 0) + 1;
        saveStoreMap(INTERACTIONS_KEY, interactions);
        showSocialToast('Link shared.', false);
        renderFeed();
        return;
      }
      var repostBtn = event.target.closest('[data-repost]');
      if (repostBtn) {
        repostPost(repostBtn.getAttribute('data-repost'));
        return;
      }
      var buyBtn = event.target.closest('[data-buy]');
      if (buyBtn) {
        openPostDetail(buyBtn.getAttribute('data-buy'));
        return;
      }

      var viewPostBtn = event.target.closest('[data-view-post]');
      if (viewPostBtn) {
        openPostDetail(viewPostBtn.getAttribute('data-view-post'));
        return;
      }

      var storeBtn = event.target.closest('[data-open-store]');
      if (storeBtn) {
        openStoreProfile(storeBtn.getAttribute('data-open-store'), storeBtn.getAttribute('data-store-name'));
        return;
      }

      var filterCatBtn = event.target.closest('[data-filter-cat]');
      if (filterCatBtn) {
        setFeedCategory(filterCatBtn.getAttribute('data-filter-cat'));
        return;
      }

      var feedCatChip = event.target.closest('[data-feed-cat]');
      if (feedCatChip) {
        setFeedCategory(feedCatChip.getAttribute('data-feed-cat'));
        return;
      }

      // Intercept clicks on store cards/rows in the Stores tab to open their Store Profile
      var storeLink = event.target.closest('.shop-card a[href^="/shop/"], .shop-row[href^="/shop/"]');
      if (storeLink) {
        var href = storeLink.getAttribute('href') || '';
        var slug = href.replace(/^\/shop\//, '').replace(/\/$/, '');
        if (slug && storeProfiles[slug]) {
          event.preventDefault();
          openStoreProfile(slug, storeProfiles[slug].name);
        }
      }
    });

    function setFeedCategory(slug) {
      activeFeedCat = slug || 'all';
      doc.querySelectorAll('[data-feed-cat]').forEach(function (chip) {
        var on = chip.getAttribute('data-feed-cat') === activeFeedCat;
        chip.classList.toggle('is-selected', on);
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (activeTab !== 'home') switchAppTab('home');
      renderFeed();
    }

    function openModal(id) {
      var el = doc.getElementById(id);
      if (!el) return;
      el.classList.remove('is-hidden');
      doc.body.classList.add('sheet-open');
    }

    function closeModal(id) {
      var el = doc.getElementById(id);
      if (!el) return;
      el.classList.add('is-hidden');
      if (!doc.querySelector('.social-modal-backdrop:not(.is-hidden)')) {
        doc.body.classList.remove('sheet-open');
      }
    }

    doc.querySelectorAll('.social-modal-backdrop').forEach(function (backdrop) {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        doc.querySelectorAll('.social-modal-backdrop:not(.is-hidden)').forEach(function (m) {
          closeModal(m.id);
        });
      }
    });

    function openPostDetail(postId) {
      var post = getActivePosts().find(function (p) { return String(p.id) === String(postId); });
      if (!post) return;

      var storeBtn = doc.getElementById('detail-store-btn');
      storeBtn.setAttribute('data-open-store', post.storeSlug);
      storeBtn.setAttribute('data-store-name', post.storeName);

      doc.getElementById('detail-store-avatar').innerHTML = avatarHtml(post.storeName, post.storeLogo, 'post-avatar');
      doc.getElementById('detail-store-name').textContent = post.storeName + (post.verified ? ' ✓' : '');
      doc.getElementById('detail-store-meta').textContent = (post.island || 'Malé') + ' · Posted ' + formatRelativeTime(post.createdAt);

      var mediaWrap = doc.getElementById('detail-media-wrap');
      var detailImg = doc.getElementById('detail-image');
      if (post.image) {
        detailImg.src = post.image;
        detailImg.alt = post.itemName || post.caption;
        mediaWrap.classList.remove('is-hidden');
      } else {
        mediaWrap.classList.add('is-hidden');
      }

      doc.getElementById('detail-category').textContent = '#' + (post.categoryTitle || post.categorySlug) + (post.availability ? ' · ' + post.availability : '');
      var left = formatTimeLeft(post.expiresAt);
      var expiryEl = doc.getElementById('detail-expiry');
      expiryEl.textContent = '⏱ ' + left.text;
      expiryEl.className = 'post-timebound-pill' + (left.urgent ? ' is-urgent' : '');

      doc.getElementById('detail-item-title').textContent = post.itemName || 'Item for sale';
      doc.getElementById('detail-price').textContent = Number(post.price) > 0 ? 'MVR ' + post.price : 'Price on request';
      doc.getElementById('detail-caption').textContent = post.caption;

      var cleanWa = String(post.whatsapp || '').replace(/[^\d]/g, '');
      var orderMsg = encodeURIComponent('Hi ' + post.storeName + '! I saw your post on Ganelaamu for "' + (post.itemName || post.caption.slice(0, 40)) + '"' + (Number(post.price) > 0 ? ' (MVR ' + post.price + ')' : '') + ' and would like to buy it.');
      var actionsHtml = '';
      if (cleanWa) {
        actionsHtml += '<a class="btn-primary detail-action-btn" href="https://wa.me/' + cleanWa + '?text=' + orderMsg + '" target="_blank" rel="noopener">Buy on WhatsApp</a>';
      }
      if (post.viber) {
        actionsHtml += '<a class="btn-secondary detail-action-btn" href="viber://chat?number=' + encodeURIComponent(post.viber) + '">Order on Viber</a>';
      }
      actionsHtml += '<button type="button" class="btn-secondary detail-action-btn" id="detail-quick-buy-btn">Add to cart</button>';

      var buyActionsEl = doc.getElementById('detail-buy-actions');
      buyActionsEl.innerHTML = actionsHtml;
      doc.getElementById('detail-quick-buy-btn').addEventListener('click', function () {
        addToCart(post);
      });

      openModal('post-detail-modal');
    }

    function openStoreProfile(storeSlug, fallbackName) {
      closeModal('post-detail-modal');
      var profile = storeProfiles[storeSlug] || {
        slug: storeSlug,
        name: fallbackName || storeSlug || 'Local Seller',
        logo: null,
        island: 'Malé',
        verified: false,
        deliveryMeta: 'Direct order',
        description: 'Community seller on Ganelaamu.',
        whatsapp: '',
        viber: ''
      };

      var storePosts = getActivePosts().filter(function (p) {
        return p.storeSlug === storeSlug || (fallbackName && p.storeName === fallbackName);
      });
      if (!profile.whatsapp && storePosts[0] && storePosts[0].whatsapp) {
        profile.whatsapp = storePosts[0].whatsapp;
      }

      doc.getElementById('profile-avatar').innerHTML = avatarHtml(profile.name, profile.logo, 'profile-avatar-img');
      doc.getElementById('profile-store-name').textContent = profile.name + (profile.verified ? ' ✓' : '');
      doc.getElementById('profile-store-meta').textContent = (profile.island || 'Malé') + ' · ' + (profile.deliveryMeta || 'Local seller');
      doc.getElementById('profile-store-desc').textContent = profile.description || '';

      var contactHtml = '';
      var cleanWa = String(profile.whatsapp || '').replace(/[^\d]/g, '');
      if (cleanWa) {
        contactHtml += '<a class="btn-primary" href="https://wa.me/' + cleanWa + '" target="_blank" rel="noopener">Message on WhatsApp</a>';
      }
      if (profile.viber) {
        contactHtml += '<a class="btn-secondary" href="viber://chat?number=' + encodeURIComponent(profile.viber) + '">Message on Viber</a>';
      }
      doc.getElementById('profile-contact-actions').innerHTML = contactHtml;

      doc.getElementById('profile-posts-count').textContent = String(storePosts.length);
      var grid = doc.getElementById('profile-posts-grid');
      if (!storePosts.length) {
        grid.innerHTML = '<p class="profile-empty-posts">No active timebound posts right now.</p>';
      } else {
        grid.innerHTML = storePosts.map(function (p) {
          var left = formatTimeLeft(p.expiresAt);
          return (
            '<button type="button" class="profile-post-tile" data-view-post="' + escapeAttr(p.id) + '">' +
              (p.image
                ? '<img src="' + escapeAttr(p.image) + '" alt="' + escapeAttr(p.itemName || '') + '" loading="lazy">'
                : '<div class="profile-post-text-thumb">' + escapeHtml((p.itemName || p.caption).slice(0, 40)) + '</div>') +
              '<span class="profile-post-overlay">' +
                (Number(p.price) > 0 ? '<strong>MVR ' + escapeHtml(p.price) + '</strong>' : '') +
                '<small>⏱ ' + escapeHtml(left.text) + '</small>' +
              '</span>' +
            '</button>'
          );
        }).join('');
      }

      openModal('store-profile-modal');
    }

    // Composer: Image upload compression + form submission
    var fileInput = doc.getElementById('post-image-file');
    var previewImg = doc.getElementById('post-image-preview');
    var uploadLabel = doc.getElementById('composer-upload-label');
    var composerForm = doc.getElementById('post-composer-form');
    var autoStore = null;
    var isPremiumUser = doc.documentElement.getAttribute('data-premium') === 'true';
    var durationSelect = doc.getElementById('post-duration');
    var premiumDurationOption = doc.getElementById('post-duration-premium');

    function syncPremiumDuration() {
      if (!durationSelect || !premiumDurationOption) return;
      premiumDurationOption.hidden = !isPremiumUser;
      if (!isPremiumUser && durationSelect.value === 'never') durationSelect.value = '336';
    }
    syncPremiumDuration();
    doc.addEventListener('premium-ready', function (event) {
      isPremiumUser = Boolean(event.detail && event.detail.premium);
      syncPremiumDuration();
    });

    if (fileInput) {
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          var img = new Image();
          img.onload = function () {
            var maxW = 900;
            var scale = Math.min(1, maxW / img.width);
            var canvas = doc.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            var ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            uploadedImageDataUrl = canvas.toDataURL('image/jpeg', 0.78);
            previewImg.src = uploadedImageDataUrl;
            previewImg.classList.remove('is-hidden');
            uploadLabel.classList.add('is-hidden');
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    // Pre-fill the store from the user's shop profile; user only edits item details.
    try {
      autoStore = JSON.parse(localStorage.getItem('ganelaamu-shop-profile-v1') || 'null');
    } catch (e) {
      autoStore = null;
    }
    try {
      var savedSeller = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || '{}');
      var storeName = (autoStore && (autoStore.name || autoStore.shop_name)) || savedSeller.storeName || '';
      var contact = (autoStore && (autoStore.whatsapp_number || autoStore.phone || autoStore.contact)) || savedSeller.whatsapp || '';
      var island = (autoStore && autoStore.island) || savedSeller.island || '';
      if (storeName) doc.getElementById('post-store-name').value = storeName;
      if (contact) doc.getElementById('post-whatsapp').value = contact;
      if (island) doc.getElementById('post-island').value = island;
    } catch (e) { /* ignore */ }

    if (composerForm) {
      composerForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!canPublish()) return;
        var catSelect = doc.getElementById('post-category');
        var catSlug = catSelect.value;
        var catTitle = catSelect.options[catSelect.selectedIndex].textContent;
        var storeName = doc.getElementById('post-store-name').value.trim();
        var storeSlug = (autoStore && (autoStore.slug || autoStore.id)) ||
          storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'user-seller';
        var whatsapp = doc.getElementById('post-whatsapp').value.trim();
        var island = doc.getElementById('post-island').value.trim() || 'Malé';
        var durationValue = doc.getElementById('post-duration').value;
        if (durationValue === 'never' && !isPremiumUser) {
          showSocialToast('Never-expiring posts are for premium shops.', true);
          return;
        }
        var durationHours = durationValue === 'never' ? 0 : Number(durationValue) || 48;
        if (!isPremiumUser && durationHours > 336) {
          showSocialToast('Free shops can post for up to 14 days.', true);
          return;
        }
        var availRadio = composerForm.querySelector('input[name="availability"]:checked');
        var availability = availRadio ? availRadio.value : 'Taking Orders';
        var imageUrl = uploadedImageDataUrl || doc.getElementById('post-image-url').value.trim();
        var created = Date.now();

        var newPost = {
          id: 'post-' + created,
          storeSlug: storeSlug,
          storeName: storeName,
          storeLogo: (autoStore && (autoStore.logo_url || autoStore.logo)) || null,
          verified: false,
          island: island,
          whatsapp: whatsapp,
          viber: whatsapp,
          categorySlug: catSlug,
          categoryTitle: catTitle,
          availability: availability,
          itemName: doc.getElementById('post-item-name').value.trim(),
          price: Number(doc.getElementById('post-price').value) || 0,
          caption: doc.getElementById('post-caption').value.trim(),
          image: imageUrl,
          createdAt: created,
          expiresAt: durationValue === 'never' ? null : created + durationHours * 3600000
        };

        var userPosts = loadUserPosts();
        userPosts.unshift(newPost);
        saveUserPosts(userPosts);

        try {
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ storeName: storeName, whatsapp: whatsapp, island: island }));
        } catch (err) { /* ignore */ }

        uploadedImageDataUrl = '';
        composerForm.reset();
        previewImg.classList.add('is-hidden');
        uploadLabel.classList.remove('is-hidden');
        doc.getElementById('post-store-name').value = storeName;
        doc.getElementById('post-whatsapp').value = whatsapp;
        doc.getElementById('post-island').value = island;

        closeModal('post-composer-modal');
        setFeedCategory('all');
        renderStoresDirectory();
        showSocialToast('Your timebound post is live at the top of the feed!', false);
      });
    }

    var commentInput = doc.getElementById('comment-text');
    if (commentInput) commentInput.addEventListener('input', updateCommentCount);
    var commentSubmit = doc.getElementById('comment-submit');
    if (commentSubmit) commentSubmit.addEventListener('click', submitComment);
    var paymentSubmit = doc.getElementById('payment-submit');
    if (paymentSubmit) paymentSubmit.addEventListener('click', submitPayment);

    var inboxList = doc.getElementById('inbox-list');
    if (inboxList) {
      inboxList.addEventListener('click', function (event) {
        var send = event.target.closest('[data-send-cart]');
        if (send) { sendCartInquiry(send.getAttribute('data-send-cart')); return; }
        var accept = event.target.closest('[data-accept-inquiry]');
        if (accept) { acceptInquiry(accept.getAttribute('data-accept-inquiry')); return; }
        var decline = event.target.closest('[data-decline-inquiry]');
        if (decline) { declineInquiry(decline.getAttribute('data-decline-inquiry')); return; }
        var pay = event.target.closest('[data-pay-inquiry]');
        if (pay) openPaymentWall(pay.getAttribute('data-pay-inquiry'));
      });
    }

    var pushButton = doc.getElementById('enable-push-btn');
    if (pushButton && 'serviceWorker' in navigator && window.PushManager) {
      pushButton.addEventListener('click', async function () {
        var status = doc.getElementById('push-status');
        try {
          var registration = await navigator.serviceWorker.ready;
          var subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: 'PLACEHOLDER_VAPID_PUBLIC_KEY'
          });
          saveStoreMap('ganelaamu-push-subscription-v1', JSON.parse(JSON.stringify(subscription)));
          if (supaClient) {
            var result = await supaClient.auth.getSession();
            var session = result.data && result.data.session;
            if (session) await supaClient.from('profiles').update({ push_subscription: subscription }).eq('id', session.user.id);
          }
          if (status) status.textContent = 'Notifications enabled.';
          notify('Notifications enabled', 'You will receive buy request updates.');
        } catch (error) {
          if (status) status.textContent = 'Push is unavailable until VAPID keys are configured.';
        }
      });
    }

    renderInbox();
    renderFeed();
    renderStoresDirectory();
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }
})();
