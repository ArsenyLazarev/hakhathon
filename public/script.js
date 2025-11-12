document.getElementById('authForm').addEventListener('submit', async function (e) {
    e.preventDefault();

    const formData = new FormData(this);
    const data = {
        firstName: formData.get('firstName'),
        lastName: formData.get('lastName'),
        password: formData.get('password')
    };

    try {
        const response = await fetch('/auth', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data)
        });

        const result = await response.json();
        const message = document.getElementById('message');

        if (result.success) {
            message.textContent = result.message;
            message.className = 'success';

            // Сохраняем данные пользователя
            localStorage.setItem('user', JSON.stringify(result.user));

            setTimeout(() => {
                window.location.href = '/schedule';
            }, 1000);
        } else {
            message.textContent = result.message;
            message.className = 'error';
        }
    } catch (error) {
        console.error('Ошибка:', error);
        document.getElementById('message').textContent = 'Ошибка соединения';
        document.getElementById('message').className = 'error';
    }
});