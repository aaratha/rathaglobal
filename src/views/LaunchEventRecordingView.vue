<script setup lang="ts">
import { RouterLink } from 'vue-router'

// The recording, on Microsoft Stream (SharePoint). `share` is the token from
// the file's "Anyone" link (the part after /:v:/p/dratha/), which lets
// signed-out visitors in. Neither of the addresses Microsoft hands out works
// here: the "Embed" code (UniqueId=...) asks for a login, and the share link
// itself refuses to load inside another site. Playback stops if the "Anyone"
// link is removed or expires.
const VIDEO_SRC =
  'https://rathaglobal-my.sharepoint.com/personal/dratha_rathaglobal_com/_layouts/15/embed.aspx?share=IQDk_D5XWJv3QIp9TG-XhFH1AXVJwJN8IGeja3GEZ6UKn10&embed=%7B%22ust%22%3Atrue%2C%22hv%22%3A%22CopyEmbedCode%22%7D'
</script>

<template>
  <main class="page-content">
    <section class="row row-narrow page-head" aria-labelledby="recording-title">
      <div class="row-inner">
        <div>
          <p class="eyebrow">Launch Event &middot; December 16, 2026</p>
          <h1 id="recording-title">Watch the Launch Event</h1>
          <p class="lede">
            The recording of the launch of the Global Remittances Report,
            <em>Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and
            Rising</em>.
          </p>

          <iframe
            :src="VIDEO_SRC"
            class="recording-frame"
            title="Recording of the Global Remittances Report launch event, December 16, 2026"
            allow="autoplay; fullscreen; picture-in-picture"
            allowfullscreen
          />
          <p class="recording-links">
            <RouterLink to="/publications#open-access" class="text-link">Get the report</RouterLink>
            <RouterLink to="/notes/remittances-hit-record-highs-2026" class="text-link"
              >Read the news release</RouterLink
            >
          </p>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.recording-frame {
  display: block;
  width: 100%;
  margin-top: 2.25rem;
  aspect-ratio: 16 / 9;
  border: 0;
  /* Holds the player's place while it loads. */
  background: var(--band-1);
}

.recording-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 2rem;
  margin: 1.75rem 0 0;
}
</style>
