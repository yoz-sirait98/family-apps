<template>
  <div class="app-shell">
    <header class="topbar">
      <RouterLink class="brand" to="/">
        <span class="brand-mark">F</span>
        <span>Family<span class="brand-light">Apps</span></span>
      </RouterLink>
      <span class="topbar-caption">YOUR FAMILY, IN ONE PLACE</span>
    </header>
    <main class="container app-container">
      <RouterView />
    </main>
    <nav class="bottom-nav" aria-label="Main navigation">
      <RouterLink to="/" class="nav-item"><span>⌂</span>Home</RouterLink>
      <RouterLink to="/recipes" class="nav-item"><span>♧</span>Recipes</RouterLink>
      <RouterLink to="/workout" class="nav-item"><span>◉</span>Workout</RouterLink>
      <RouterLink to="/settings" class="nav-item"><span>⚙</span>Settings</RouterLink>
    </nav>
  </div>
</template>
