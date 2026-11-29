async function consultarSiputzx(
    pregunta,
    prompt,
    imagen
) {

    const body = {
        content: pregunta,
        user: 'whatsapp-bot',
        prompt: prompt,
        model: 'gemini'
    }

    if (imagen) {
        body.imageBuffer = imagen
    }

    const response = await axios.post(
        'https://ai.siputzx.my.id',
        body,
        {
            timeout: 45000,
            maxContentLength: 2 * 1024 * 1024,

            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        }
    )

    return extraerRespuesta(response.data)
}
