<script setup lang="ts">
const modules = [
  { title: 'Recipes', description: 'Save the meals everyone loves.', icon: '♧', route: '/recipes', tone: 'peach' },
  { title: 'Workout', description: 'Build healthy routines together.', icon: '◉', route: '/workout', tone: 'mint' },
  { title: 'Family Calendar', description: 'Keep important days close.', icon: '▦', route: '#', tone: 'lavender', soon: true },
  { title: 'Shopping List', description: 'Remember what the home needs.', icon: '☷', route: '#', tone: 'butter', soon: true }
]
</script>

<template>
  <section class="welcome-block">
    <p class="eyebrow">A LITTLE SPACE FOR THE PEOPLE YOU LOVE</p>
    <h1>Good things happen<br /><span>when we're together.</span></h1>
    <p class="welcome-copy">A calmer way to organize everyday family life.</p>
  </section>

  <section class="section-heading">
    <div>
      <p class="eyebrow">YOUR SPACE</p>
      <h2>Explore your family hub</h2>
    </div>
    <span class="date-chip">FAMILY HOME</span>
  </section>

  <section class="module-grid">
    <article v-for="item in modules" :key="item.title" class="module-card" :class="item.tone">
      <div class="module-icon">{{ item.icon }}</div>
      <div class="module-content">
        <span v-if="item.soon" class="soon-label">COMING SOON</span>
        <h3>{{ item.title }}</h3>
        <p>{{ item.description }}</p>
        <RouterLink v-if="!item.soon" :to="item.route" class="module-link">Explore <span>→</span></RouterLink>
        <span v-else class="module-link muted">On our roadmap</span>
      </div>
    </article>
  </section>

  <section class="note-card">
    <div class="note-symbol">✦</div>
    <div>
      <h3>Made for your everyday</h3>
      <p>Your private family space. Simple, thoughtful, and always close.</p>
    </div>
  </section>
</template>
