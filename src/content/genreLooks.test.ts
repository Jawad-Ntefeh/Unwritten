import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK, GENRE_LOOKS, genreLook } from './genreLooks'
import { GENRES } from './genres'

describe('genre looks', () => {
  it('cover the eight genres of the art bible with their accents', () => {
    expect(GENRE_LOOKS.map((g) => [g.name, g.accent])).toEqual([
      ['High fantasy', '#F2E3C6'],
      ['Cultivation', '#2EC4B6'],
      ['Creature collector', '#FF8A65'],
      ['Cyberpunk', '#FF3EA5'],
      ['Post-apocalypse', '#E07A3F'],
      ['Dungeon tower', '#C9F2FF'],
      ['Cosmic horror', '#C8E64B'],
      ['Space frontier', '#4FD8FF'],
    ])
  })

  it('match genre strings, with the System accent as the default', () => {
    expect(genreLook(GENRES[0]!.genre).id).toBe('highFantasy')
    expect(genreLook('Cyberpunk noir').id).toBe('cyberpunk')
    expect(genreLook('xianxia cultivation').id).toBe('cultivation')
    expect(genreLook('something new')).toBe(DEFAULT_LOOK)
    expect(DEFAULT_LOOK.accent).toBe('#4FD8FF')
  })

  it('never use a rarity colour as a genre accent', () => {
    const rarity = ['#9AA3AD', '#4ADE80', '#3B9BFF', '#B36BFF', '#FFC53D', '#FF4D4D']
    for (const g of GENRE_LOOKS) expect(rarity).not.toContain(g.accent)
  })
})
