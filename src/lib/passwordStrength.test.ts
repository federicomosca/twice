import assert from 'node:assert/strict'
import { test } from 'node:test'
import { passwordStrength } from './passwordStrength.ts'

const EXAMPLES = {
  weak: ['1234', '19840521', '123456789012345678', 'password', 'P4ssw0rd!', 'cavallo2026!', 'aaaaaaaaaaaaaaaaaaaa', 'ciao ciao ciao ciao'],
  fair: ['aK7xQ2mR9tLw', 'cavallo batteria 47'],
  strong: ['cavallo batteria graffetta corretta', 'vT9#mK2$xR7!pL4&'],
}
for (const [level, passwords] of Object.entries(EXAMPLES)) {
  test(`${level} passwords`, () => {
    for (const password of passwords) assert.equal(passwordStrength(password).level, level, password)
  })
}

test('the score stays between 0 and 1', () => {
  assert.equal(passwordStrength('').score, 0)
  assert.equal(passwordStrength('cavallo batteria graffetta corretta').score, 1)
})
