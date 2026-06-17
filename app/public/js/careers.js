const allCheckbox = document.querySelector('[data-planet="all"]');
const planetCheckboxes = document.querySelectorAll('.planet-filter');
const jobCards = document.querySelectorAll('.job-card');
const noJobsMessage = document.getElementById('no-jobs-message');

function updateBadgeStyles() {
  document.querySelectorAll('[data-planet]').forEach(input => {
    const badge = input.nextElementSibling;
    if (input.checked) {
      badge.classList.add('filter-badge-active');
    } else {
      badge.classList.remove('filter-badge-active');
    }
  });
}

function filterJobs() {
  const selectedPlanets = Array.from(planetCheckboxes)
    .filter(cb => cb.checked)
    .map(cb => cb.dataset.planet);

  let visibleCount = 0;

  jobCards.forEach(card => {
    const planet = card.dataset.planet;
    if (selectedPlanets.includes(planet)) {
      card.classList.remove('hidden');
      visibleCount++;
    } else {
      card.classList.add('hidden');
    }
  });

  if (visibleCount === 0) {
    noJobsMessage.classList.remove('hidden');
  } else {
    noJobsMessage.classList.add('hidden');
  }

  const allChecked = planetCheckboxes.length === selectedPlanets.length;
  allCheckbox.checked = allChecked;
  updateBadgeStyles();
}

allCheckbox.addEventListener('change', function() {
  planetCheckboxes.forEach(cb => cb.checked = this.checked);
  filterJobs();
});

planetCheckboxes.forEach(cb => {
  cb.addEventListener('change', filterJobs);
});
