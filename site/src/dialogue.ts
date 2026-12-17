export const lines = {
  overwhelmed: 'Oh my gosh. **SO MUCH TEXT**. But I need the context, and I’m not ready to compact.',
  thinking: '~Hmm~...',
  relieved: 'Ahhh. It’s all ^there^. I just don’t have to ^look^ at it.',
  handoff: 'Your turn! Type `/sweep` to fold that last exchange into the card.',
  folded: 'All tucked away. Try `/unsweep` or `/sweep` to bring it back.',
  expanded: 'Your turn! Type `/sweep` to fold the conversation.',
  correction: 'That wasn’t quite right.',
  success: 'You got it! Now go install it for yourself.',
  reminder: 'Go install it!',
  graffiti: 'I’m just making the site accurate based on your behavior.',
  fine: 'This is fine.',
  warning: 'What the heck are you doing?!',
  explanation: 'Were you raised in a barn? We just met and you’re already giving me your API key?!',
  calm: 'Okay.',
}

export function spokenWord(text: string) {
  return text.toLowerCase().replaceAll('’', "'").replace(/[^a-z']/g, '')
}
