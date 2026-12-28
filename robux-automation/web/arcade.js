import { mount } from 'svelte';
import LoginGuide from './shared/LoginGuide.svelte';
import Arcade from './arcade/Arcade.svelte';
import './arcade/style.css';
mount(Arcade, { target: document.getElementById('arcade') });
mount(LoginGuide, { target: document.body });
