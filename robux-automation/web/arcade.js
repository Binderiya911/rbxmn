import { mount } from 'svelte';
import Arcade from './arcade/Arcade.svelte';
import './arcade/style.css';
mount(Arcade, { target: document.getElementById('arcade') });
